import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { TeamsService } from './teams.service.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { QueryTeamsDto } from './dto/query-teams.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamMemberDto } from './dto/team-member.dto.js';

@Controller()
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @MessagePattern('createTeam')
  create(@Payload() createTeamDto: CreateTeamDto) {
    return this.teamsService.create(createTeamDto);
  }

  @MessagePattern('teamFilterOptions')
  options() {
    return this.teamsService.options();
  }

  @MessagePattern('findAllTeams')
  findAll(@Payload() queryTeamsDto: QueryTeamsDto) {
    return this.teamsService.findAll(queryTeamsDto);
  }

  @MessagePattern('findOneTeam')
  findOne(@Payload() id: number) {
    return this.teamsService.findOne(id);
  }

  @MessagePattern('updateTeam')
  update(@Payload() updateTeamDto: UpdateTeamDto) {
    return this.teamsService.update(updateTeamDto.id, updateTeamDto);
  }

  @MessagePattern('removeTeam')
  remove(@Payload() id: number) {
    return this.teamsService.remove(id);
  }

  @MessagePattern('addTeamMember')
  addMember(@Payload() dto: TeamMemberDto) {
    return this.teamsService.addMember(dto.teamId, dto.workforceUserId);
  }

  @MessagePattern('removeTeamMember')
  removeMember(@Payload() dto: TeamMemberDto) {
    return this.teamsService.removeMember(dto.teamId, dto.workforceUserId);
  }
}