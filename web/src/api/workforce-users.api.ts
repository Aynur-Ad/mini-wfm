import { http } from "./http";
import type {
  CreateWorkforceUserDto,
  PaginatedResponse,
  QueryWorkforceUsersParams,
  UpdateWorkforceUserDto,
  WorkforceUser,
} from "../types";

export async function getWorkforceUsers(
  params?: QueryWorkforceUsersParams,
  signal?: AbortSignal,
): Promise<PaginatedResponse<WorkforceUser>> {
  const { data } = await http.get<PaginatedResponse<WorkforceUser>>(
    "/workforce-users",
    { params, signal },
  );
  return data;
}

export async function getWorkforceUserById(id: number): Promise<WorkforceUser> {
  const { data } = await http.get<WorkforceUser>(`/workforce-users/${id}`);
  return data;
}

export async function createWorkforceUser(
  payload: CreateWorkforceUserDto,
): Promise<WorkforceUser> {
  const { data } = await http.post<WorkforceUser>("/workforce-users", payload);
  return data;
}

export async function updateWorkforceUser(
  id: number,
  payload: UpdateWorkforceUserDto,
): Promise<WorkforceUser> {
  const { data } = await http.patch<WorkforceUser>(
    `/workforce-users/${id}`,
    payload,
  );
  return data;
}

export async function deleteWorkforceUser(id: number): Promise<void> {
  await http.delete(`/workforce-users/${id}`);
}
export async function importWorkforceUsers(
  file: File,
): Promise<{ imported: number }> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await http.post<{ imported: number }>(
    "/workforce-users/import",
    form,
    {
      headers: { "Content-Type": undefined },
    },
  );
  return data;
}
