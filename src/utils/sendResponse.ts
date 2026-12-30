import { Response } from "express";

interface ResponseOptions<T> {
  statusCode?: number;
  message: string;
  data?: T;
}

export const sendResponse = <T>(res: Response, options: ResponseOptions<T>) => {
  res.status(options.statusCode || 200).json({
    success: true,
    message: options.message,
    data: options.data,
  });
};
