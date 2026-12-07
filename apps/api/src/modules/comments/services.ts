import type { Prisma } from "@prisma/client";
import { commentRepository } from "./repositories";
export const commentService = { list: commentRepository.list, get: commentRepository.get, task: commentRepository.task, create: commentRepository.create, update: commentRepository.update, delete: commentRepository.delete };
