export class QueryTeamsDto {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  hasActiveMembers?: boolean;
}
