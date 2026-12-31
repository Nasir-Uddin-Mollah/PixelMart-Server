import { ObjectId } from "mongodb";
import { randomBytes } from "crypto";
import Stripe from "stripe";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import { AuthUser } from "../../types/express";
import { IOrder, IPayment, IOrderItem, OrderStats } from "./order.interface";

let stripeClient: Stripe | null = null;
let indexPromise: Promise<unknown> | null = null;

export const getStripe = (): Stripe => {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();

  if (!secretKey) {
    throw new AppError(
      503,
      "Stripe is not configured on Express. Add STRIPE_SECRET_KEY to pixelmart-server/.env and restart the backend server."
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }

  return stripeClient;
};

interface OrderProductDoc {
  title: string;
  price: number;
  discountPrice?: number;
  images?: string[];
  status: string;
  sellerId: string;
  salesCount?: number;
  fileUrl?: string;
  updatedAt?: Date;
}

const getOrderCollection = () => getDB().collection<IOrder>("orders");
const getPaymentCollection = () => getDB().collection<IPayment>("payments");
const getProductCollection = () =>
  getDB().collection<OrderProductDoc>("products");
const getUserCollection = () => getDB().collection("user");

const ensureIndexes = async () => {
  if (!indexPromise) {
    indexPromise = Promise.all([
      getPaymentCollection().createIndex(
        { transactionId: 1 },
        { unique: true }
      ),
      getOrderCollection().createIndex({ paymentGroupId: 1 }),
    ]).catch((err) => {
      indexPromise = null;
      throw err;
    });
  }
  await indexPromise;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const effectiveUnitPrice = (product: {
  price: number;
  discountPrice?: number;
}) =>
  product.discountPrice !== undefined && product.discountPrice !== null
    ? Number(product.discountPrice)
    : Number(product.price);

const makeOrderNumber = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `PM-${datePart}-${randomBytes(3).toString("hex").toUpperCase()}`;
};

const computeStats = (orders: IOrder[]): OrderStats => {
  const stats: OrderStats = {
    totalOrders: orders.length,
    pendingOrders: 0,
    paidOrders: 0,
    cancelledOrders: 0,
    totalRevenue: 0,
    totalItemsSold: 0,
  };

  for (const order of orders) {
    if (order.status === "cancelled") stats.cancelledOrders += 1;
    else if (order.status === "pending") stats.pendingOrders += 1;

    if (order.paymentStatus === "paid") {
      stats.paidOrders += 1;
      stats.totalRevenue = roundMoney(stats.totalRevenue + order.totalAmount);
      stats.totalItemsSold += order.items.length;
    }
  }

  return stats;
};

const findOrdersByPaymentGroup = (paymentGroupId: string) =>
  getOrderCollection()
    .find({ paymentGroupId })
    .sort({ createdAt: 1 })
    .toArray();

const getPaymentGroupFromSession = (session: Stripe.Checkout.Session) => {
  const fromMeta = session.metadata?.paymentGroupId?.trim();
  return fromMeta || session.id;
};

const getBuyerIdFromSession = (session: Stripe.Checkout.Session) => {
  return (
    session.metadata?.buyerId?.trim() ||
    session.metadata?.userId?.trim() ||
    ""
  );
};

/**
 * Step 1 of checkout (called by Next.js /api/checkout_sessions with user JWT).
 * Validates products and prices from MongoDB and creates pending orders.
 * Never trusts prices or user IDs from the browser.
 */
export const prepareCheckout = async (
  user: AuthUser,
  input: {
    type?: unknown;
    productIds?: unknown;
    productId?: unknown;
    fromCart?: unknown;
    orderId?: unknown;
  }
) => {
  const userDoc = await getUserCollection().findOne(
    { _id: new ObjectId(user.id) },
    { projection: { name: 1, email: 1, cart: 1 } }
  );

  if (!userDoc) {
    throw new AppError(401, "User account not found");
  }

  const buyerEmail = String(userDoc.email || user.email || "");

  // Mode A: Pay an existing pending order from My Orders
  if (input.type === "order" || typeof input.orderId === "string") {
    const orderId = typeof input.orderId === "string" ? input.orderId : "";

    if (!ObjectId.isValid(orderId)) {
      throw new AppError(400, "Valid orderId is required");
    }

    const existing = await getOrderCollection().findOne({
      _id: new ObjectId(orderId),
      buyerId: user.id,
    });

    if (!existing) {
      throw new AppError(404, "Order not found");
    }
    if (existing.paymentStatus === "paid") {
      throw new AppError(400, "This order is already paid.");
    }
    if (existing.status !== "pending") {
      throw new AppError(400, "Only pending orders can be paid. This order was cancelled.");
    }

    const activeCount = await getProductCollection().countDocuments({
      _id: { $in: existing.items.map((i) => new ObjectId(i.productId)) },
      status: "active",
    });
    if (activeCount !== existing.items.length) {
      throw new AppError(
        400,
        "One or more products in this order are no longer available."
      );
    }
    if (existing.totalAmount < 0.5) {
      throw new AppError(400, "Order total is below Stripe's $0.50 minimum.");
    }

    const paymentGroupId = new ObjectId().toString();
    await getOrderCollection().updateOne(
      { _id: existing._id },
      { $set: { paymentGroupId, updatedAt: new Date() } }
    );

    const fresh = (await getOrderCollection().findOne({
      _id: existing._id,
    })) as IOrder;

    return buildPreparePayload([fresh], paymentGroupId, fresh.checkoutGroupId, {
      id: user.id,
      email: buyerEmail,
    });
  }

  // Mode B: New checkout from productIds or from cart
  let rawIds: string[] = [];
  if (input.fromCart === true || input.type === "cart") {
    const cart = Array.isArray(userDoc.cart) ? (userDoc.cart as unknown[]) : [];
    rawIds = cart.map((v) => String(v));
  } else if (Array.isArray(input.productIds)) {
    rawIds = input.productIds.map((v) => String(v));
  } else if (typeof input.productId === "string") {
    rawIds = [input.productId];
  }

  const productIds = Array.from(
    new Set(rawIds.filter((id) => ObjectId.isValid(id)))
  );

  if (productIds.length === 0) {
    throw new AppError(400, "No products selected for checkout");
  }

  const products = await getProductCollection()
    .find({ _id: { $in: productIds.map((id) => new ObjectId(id)) } })
    .toArray();

  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const resolvedProducts = productIds.map((id) => {
    const p = productMap.get(id);
    if (!p || p.status !== "active") {
      throw new AppError(
        400,
        "One or more selected products are no longer available. Please refresh your cart."
      );
    }
    if (String(p.sellerId) === user.id) {
      throw new AppError(400, `You cannot purchase your own product "${p.title}".`);
    }
    const unitPrice = effectiveUnitPrice(p);
    if (unitPrice < 0.5) {
      throw new AppError(
        400,
        `Product "${p.title}" is below Stripe's $0.50 minimum payment. Please ask the seller to adjust its price.`
      );
    }
    return p;
  });

  const ownedOrder = await getOrderCollection().findOne({
    buyerId: user.id,
    paymentStatus: "paid",
    "items.productId": { $in: productIds },
  });

  if (ownedOrder) {
    const ownedTitle =
      ownedOrder.items.find((i) => productIds.includes(i.productId))?.title ||
      "A selected product";
    throw new AppError(
      409,
      `You already own "${ownedTitle}". Paid products can be downloaded from My Orders and cannot be purchased twice.`
    );
  }

  // Group by seller so each seller gets a clean single-seller order
  const groups = new Map<string, typeof resolvedProducts>();
  for (const p of resolvedProducts) {
    const sellerId = String(p.sellerId);
    const list = groups.get(sellerId) || [];
    list.push(p);
    groups.set(sellerId, list);
  }

  const sellerIds = Array.from(groups.keys()).filter((id) =>
    ObjectId.isValid(id)
  );
  const sellerDocs = sellerIds.length
    ? await getUserCollection()
        .find({ _id: { $in: sellerIds.map((id) => new ObjectId(id)) } })
        .project({ name: 1, storeName: 1 })
        .toArray()
    : [];
  const sellerNameMap = new Map(
    sellerDocs.map((s) => [String(s._id), String(s.storeName || s.name || "Seller")])
  );

  const now = new Date();
  const checkoutGroupId = new ObjectId().toString();
  const paymentGroupId = checkoutGroupId;

  const newOrders: IOrder[] = Array.from(groups.entries()).map(
    ([sellerId, items]) => {
      const orderItems: IOrderItem[] = items.map((p) => ({
        productId: String(p._id),
        title: String(p.title),
        price: Number(p.price),
        ...(p.discountPrice !== undefined && p.discountPrice !== null
          ? { discountPrice: Number(p.discountPrice) }
          : {}),
        unitPrice: effectiveUnitPrice(p),
        image: Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : "",
      }));

      const totalAmount = roundMoney(
        orderItems.reduce((sum, item) => sum + item.unitPrice, 0)
      );

      return {
        orderNumber: makeOrderNumber(),
        checkoutGroupId,
        paymentGroupId,
        buyerId: user.id,
        buyerName: String(userDoc.name || "Buyer"),
        buyerEmail,
        sellerId,
        sellerStoreName: sellerNameMap.get(sellerId) || "Seller",
        items: orderItems,
        totalAmount,
        currency: "usd",
        paymentMethod: "stripe",
        paymentStatus: "unpaid",
        status: "pending",
        createdAt: now,
        updatedAt: now,
      };
    }
  );

  const insertResult = await getOrderCollection().insertMany(newOrders);
  const insertedIds = Object.values(insertResult.insertedIds);
  const insertedOrders = await getOrderCollection()
    .find({ _id: { $in: insertedIds } })
    .sort({ createdAt: 1 })
    .toArray();

  return buildPreparePayload(insertedOrders, paymentGroupId, checkoutGroupId, {
    id: user.id,
    email: buyerEmail,
  });
};

const buildPreparePayload = (
  orders: IOrder[],
  paymentGroupId: string,
  checkoutGroupId: string,
  buyer: { id: string; email: string }
) => {
  // Stripe amounts are always in cents: $25.00 -> 2500
  const lineItems = orders.flatMap((order) =>
    order.items.map((item) => ({
      name: item.title,
      unitAmount: Math.round(item.unitPrice * 100),
      image: /^https:\/\//i.test(item.image) ? item.image : "",
    }))
  );

  const totalAmountCents = lineItems.reduce(
    (sum, item) => sum + item.unitAmount,
    0
  );

  return {
    paymentGroupId,
    checkoutGroupId,
    orderIds: orders.map((o) => String(o._id)),
    lineItems,
    totalAmountCents,
    amountDollars: roundMoney(totalAmountCents / 100),
    currency: "usd",
    buyer: {
      id: buyer.id,
      email: buyer.email,
    },
  };
};

export const attachStripeSession = async (
  user: AuthUser,
  input: { orderIds?: unknown; stripeSessionId?: unknown }
) => {
  if (
    !Array.isArray(input.orderIds) ||
    typeof input.stripeSessionId !== "string" ||
    !input.stripeSessionId.trim()
  ) {
    throw new AppError(400, "orderIds and stripeSessionId are required");
  }

  const objectIds = input.orderIds
    .map((v) => String(v))
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  await getOrderCollection().updateMany(
    { _id: { $in: objectIds }, buyerId: user.id, paymentStatus: "unpaid" },
    {
      $set: {
        stripeSessionId: input.stripeSessionId.trim(),
        updatedAt: new Date(),
      },
    }
  );

  return { updated: true };
};

export const abandonCheckout = async (
  user: AuthUser,
  checkoutGroupId: unknown
) => {
  if (typeof checkoutGroupId !== "string" || !checkoutGroupId.trim()) {
    throw new AppError(400, "checkoutGroupId is required");
  }

  // Remove only the temporary unpaid pending orders created for this checkout
  // (never touches cart or paid orders)
  await getOrderCollection().deleteMany({
    checkoutGroupId: checkoutGroupId.trim(),
    buyerId: user.id,
    paymentStatus: "unpaid",
    status: "pending",
  });

  return { cleaned: true };
};

/**
 * Core idempotent fulfillment — shared by Success Page POST /orders and Stripe Webhook.
 * Re-reads session from Stripe when only an ID is given, checks status === 'complete'
 * and payment_status === 'paid', verifies amount in cents, and logs to `payments`
 * collection without duplicates (transactionId unique check + unique index).
 */
export const fulfillPaidSession = async (
  inputSession: Stripe.Checkout.Session,
  options: { expectedBuyerId?: string } = {}
): Promise<IOrder[]> => {
  await ensureIndexes();
  const stripe = getStripe();

  // Always fetch fresh from Stripe if we weren't given an expanded fresh session
  const session = await stripe.checkout.sessions.retrieve(inputSession.id, {
    expand: ["payment_intent"],
  });

  if (session.status !== "complete" || session.payment_status !== "paid") {
    throw new AppError(
      400,
      `Payment is not complete (session status: ${session.status}, payment: ${session.payment_status}).`
    );
  }

  const sessionBuyerId = getBuyerIdFromSession(session);
  if (options.expectedBuyerId && sessionBuyerId !== options.expectedBuyerId) {
    throw new AppError(
      403,
      "This payment session belongs to a different account."
    );
  }

  let orders: IOrder[] = [];
  const paymentGroupId = session.metadata?.paymentGroupId?.trim();
  if (paymentGroupId) {
    orders = await findOrdersByPaymentGroup(paymentGroupId);
  }

  if (orders.length === 0) {
    orders = await getOrderCollection()
      .find({ stripeSessionId: session.id })
      .sort({ createdAt: 1 })
      .toArray();
  }

  if (orders.length === 0) {
    throw new AppError(404, "No orders were found for this payment session.");
  }

  const orderBuyerIds = new Set(orders.map((o) => o.buyerId));
  if (
    sessionBuyerId &&
    (orderBuyerIds.size !== 1 || !orderBuyerIds.has(sessionBuyerId))
  ) {
    throw new AppError(
      400,
      "Payment session buyer does not match the order buyer."
    );
  }

  // Amount verification (Stripe smallest currency unit = cents)
  const expectedCents = Math.round(
    orders.reduce((sum, o) => sum + o.totalAmount, 0) * 100
  );
  if (session.amount_total !== null && session.amount_total !== expectedCents) {
    throw new AppError(
      400,
      "Payment amount does not match the order total. Please contact support."
    );
  }

  const transactionId = extractTransactionId(session);
  const buyerId = orders[0].buyerId;
  const now = new Date();

  for (const order of orders) {
    if (order.paymentStatus === "paid" && order.status === "completed") continue;

    const result = await getOrderCollection().updateOne(
      { _id: order._id, paymentStatus: "unpaid" },
      {
        $set: {
          paymentStatus: "paid",
          status: "completed",
          transactionId,
          paidAt: now,
          updatedAt: now,
          stripeSessionId: session.id,
        },
      }
    );

    if (result.modifiedCount === 1) {
      const productObjectIds = order.items.map(
        (item) => new ObjectId(item.productId)
      );
      const productIds = order.items.map((item) => item.productId);

      if (productObjectIds.length > 0) {
        await getProductCollection().updateMany(
          { _id: { $in: productObjectIds } },
          { $inc: { salesCount: 1 }, $set: { updatedAt: now } }
        );
      }

      // Remove purchased items from buyer's cart
      await getUserCollection().updateOne(
        { _id: new ObjectId(buyerId) },
        { $pull: { cart: { $in: productIds } } } as never
      );
    }
  }

  // Log payment separately (guide Section 7 — idempotent by transactionId)
  const existingPayment = await getPaymentCollection().findOne({ transactionId });
  if (!existingPayment) {
    const paymentDoc: IPayment = {
      userId: buyerId,
      userEmail:
        session.customer_details?.email || orders[0].buyerEmail || "",
      orderIds: orders
        .map((o) => o._id)
        .filter((id): id is ObjectId => Boolean(id)),
      amount: roundMoney((session.amount_total || expectedCents) / 100),
      currency: (session.currency || orders[0].currency || "usd").toLowerCase(),
      transactionId,
      stripeSessionId: session.id,
      paymentMethod: "stripe",
      paymentStatus: "paid",
      paidAt: now,
      createdAt: now,
    };

    try {
      await getPaymentCollection().insertOne(paymentDoc);
    } catch (err: unknown) {
      // Duplicate key race between webhook and success page is safe to ignore
      const code = (err as { code?: number })?.code;
      if (code !== 11000) throw err;
    }
  }

  const updated = await getOrderCollection()
    .find({ _id: { $in: orders.map((o) => o._id!) } })
    .sort({ createdAt: 1 })
    .toArray();

  return updated;
};

const extractTransactionId = (session: Stripe.Checkout.Session): string => {
  const pi = session.payment_intent;
  if (typeof pi === "string" && pi.trim()) return pi;
  if (pi && typeof pi === "object" && "id" in pi) return String(pi.id);
  return session.id;
};

/**
 * Guide Section 4 + 7: Success page verifies session with Stripe, then POSTs to
 * Express `POST /api/v1/orders`. We verify again server-side against Stripe and
 * our own DB so nobody can fake amount, buyerId, or paymentStatus.
 */
export const createOrderFromSuccess = async (
  user: AuthUser,
  body: Record<string, unknown>
) => {
  const sessionId =
    typeof body.sessionId === "string"
      ? body.sessionId
      : typeof body.session_id === "string"
        ? body.session_id
        : "";

  if (!sessionId.trim()) {
    throw new AppError(400, "session_id is required to record this order");
  }

  const stripe = getStripe();

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId.trim(), {
      expand: ["line_items", "payment_intent"],
    });
  } catch {
    throw new AppError(400, "Invalid or unknown Stripe checkout session.");
  }

  // Guard — only 'complete' and 'paid' means money was received
  if (session.status !== "complete") {
    return {
      paid: false,
      sessionStatus: session.status || "open",
      paymentStatus: session.payment_status,
      orders: [],
    };
  }

  if (session.payment_status !== "paid") {
    return {
      paid: false,
      sessionStatus: session.status,
      paymentStatus: session.payment_status,
      orders: [],
    };
  }

  const orders = await fulfillPaidSession(session, {
    expectedBuyerId: user.id,
  });

  return {
    paid: true,
    sessionStatus: session.status,
    paymentStatus: session.payment_status,
    orders,
  };
};

export const handleWebhookEvent = async (
  rawBody: Buffer | string,
  signature: string | undefined
) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    throw new AppError(
      503,
      "STRIPE_WEBHOOK_SECRET is not configured on Express."
    );
  }

  if (!signature) {
    throw new AppError(400, "Missing Stripe-Signature header");
  }

  const stripe = getStripe();

  let event: Stripe.Event;
  try {
    // Raw bytes only — never parsed JSON
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    throw new AppError(400, "Webhook signature verification failed");
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "paid") {
        await fulfillPaidSession(session);
      }
      break;
    }

    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      const paymentGroupId = session.metadata?.paymentGroupId?.trim();
      const filter = paymentGroupId
        ? { paymentGroupId }
        : { stripeSessionId: session.id };
      await getOrderCollection().updateMany(
        { ...filter, paymentStatus: "unpaid", status: "pending" },
        { $set: { status: "cancelled", updatedAt: new Date() } }
      );
      break;
    }

    case "payment_intent.payment_failed": {
      const pi = event.data.object as Stripe.PaymentIntent;
      console.warn(
        `[Stripe webhook] payment_intent.payment_failed: ${pi.id} (${pi.last_payment_error?.message || "declined"})`
      );
      break;
    }

    default:
      // Safely ignore events we don't handle
      break;
  }

  return { received: true };
};

export const getBuyerOrders = async (userId: string) => {
  const orders = await getOrderCollection()
    .find({ buyerId: userId })
    .sort({ createdAt: -1 })
    .toArray();

  return { stats: computeStats(orders), orders };
};

export const getSellerOrders = async (sellerId: string) => {
  const orders = await getOrderCollection()
    .find({ sellerId })
    .sort({ createdAt: -1 })
    .toArray();

  return { stats: computeStats(orders), orders };
};

export const getAdminOrders = async (query: {
  status?: string;
  paymentStatus?: string;
}) => {
  const allOrders = await getOrderCollection()
    .find({})
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();

  let filtered = allOrders;
  if (query.status && ["pending", "completed", "cancelled"].includes(query.status)) {
    filtered = filtered.filter((o) => o.status === query.status);
  }
  if (query.paymentStatus && ["paid", "unpaid"].includes(query.paymentStatus)) {
    filtered = filtered.filter((o) => o.paymentStatus === query.paymentStatus);
  }

  return { stats: computeStats(allOrders), orders: filtered };
};

export const cancelOrder = async (user: AuthUser, id: string) => {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid order id");
  }

  const order = await getOrderCollection().findOne({
    _id: new ObjectId(id),
    buyerId: user.id,
  });

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.paymentStatus === "paid") {
    throw new AppError(
      400,
      "Paid orders cannot be cancelled. You already own this item."
    );
  }

  if (order.status === "cancelled") {
    return order;
  }

  await getOrderCollection().updateOne(
    { _id: new ObjectId(id) },
    { $set: { status: "cancelled", updatedAt: new Date() } }
  );

  // Best-effort: expire open Stripe session so an old payment link cannot be paid
  if (order.stripeSessionId && process.env.STRIPE_SECRET_KEY?.trim()) {
    try {
      const stripe = getStripe();
      const prev = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
      if (prev.status === "open") {
        await stripe.checkout.sessions.expire(order.stripeSessionId);
      }
    } catch {
      // Ignore — order is already marked cancelled in DB
    }
  }

  const updated = await getOrderCollection().findOne({ _id: new ObjectId(id) });
  return updated || order;
};

export const getDownloadForProduct = async (
  user: AuthUser,
  productId: string
) => {
  if (!ObjectId.isValid(productId)) {
    throw new AppError(400, "Invalid product id");
  }

  const product = await getProductCollection().findOne({
    _id: new ObjectId(productId),
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  const isOwnerOrAdmin = user.role === "admin" || product.sellerId === user.id;
  let order: IOrder | null = null;

  if (!isOwnerOrAdmin) {
    order = await getOrderCollection().findOne({
      buyerId: user.id,
      paymentStatus: "paid",
      "items.productId": productId,
    });

    if (!order) {
      throw new AppError(
        403,
        "You can only download products you have purchased."
      );
    }
  }

  const fileUrl = String(product.fileUrl || "").trim();
  if (!fileUrl) {
    throw new AppError(
      404,
      "The seller has not added a download file link for this product yet. Please contact the seller."
    );
  }

  return {
    productId,
    title: String(product.title),
    fileUrl,
    orderNumber: order?.orderNumber || null,
  };
};

export const _internal = {
  getPaymentGroupFromSession,
};
