export class QueryTeamsDto {
  table?: string;

  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  hasActiveMembers?: boolean;
}
