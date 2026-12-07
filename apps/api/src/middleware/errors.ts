import type { ErrorRequestHandler, Request, Response } from "express";
import { ZodError } from "zod";

export function validationError(res: Response, error: ZodError): void {
  res.status(400).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      requestId: res.locals.requestId,
      details: error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    },
  });
}

export function notFound(res: Response, message = "Resource not found"): void {
  res.status(404).json({ error: { code: "NOT_FOUND", message, requestId: res.locals.requestId } });
}

export function errorResponse(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
}

export const errorHandler: ErrorRequestHandler = (error, _req: Request, res: Response, _next) => {
  console.error(error);
  errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Internal server error");
};
