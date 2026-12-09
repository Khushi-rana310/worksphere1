import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { projectCreateSchema, projectIdSchema, projectListSchema, projectUpdateSchema } from "../modules/projects/schemas";
import { registerOperation, paginationQuery, paginatedResponse, dataResponse } from "./shared";
export function registerProjects(r: OpenAPIRegistry) {
  registerOperation(r,{method:"get",path:"/api/v1/projects",tag:"projects",summary:"List projects",request:{query:projectListSchema},successSchema:paginatedResponse});
  registerOperation(r,{method:"get",path:"/api/v1/projects/{id}",tag:"projects",summary:"Get a project",request:{params:projectIdSchema},successSchema:dataResponse});
  registerOperation(r,{method:"post",path:"/api/v1/projects",tag:"projects",summary:"Create a project",request:{body:projectCreateSchema},requestBodyExample:{name:"Website redesign",description:"Q3 customer portal work",status:"ACTIVE"},success:201,successSchema:dataResponse});
  registerOperation(r,{method:"patch",path:"/api/v1/projects/{id}",tag:"projects",summary:"Update a project",request:{params:projectIdSchema,body:projectUpdateSchema},successSchema:dataResponse});
  registerOperation(r,{method:"delete",path:"/api/v1/projects/{id}",tag:"projects",summary:"Delete a project",request:{params:projectIdSchema},success:204,successSchema:z.object({}),errors:[400,401,403,404]});
}
