import 'reflect-metadata';
import { expect,it,vi } from 'vitest';
import { firstValueFrom,of } from 'rxjs';
import type { ClientProxy } from '@nestjs/microservices';
import { MyNotificationsController } from './my-notifications.controller.js';
import { AccountRole } from '../accounts/account-role.js';
it('dört işlem oturumdaki kullanıcıyı taşır; query içinde accountId gönderilmez',async()=>{
 const send=vi.fn().mockReturnValue(of({updated:0}));const c=new MyNotificationsController({send} as unknown as ClientProxy);const user={id:2,username:'viewer',role:AccountRole.VIEWER};
 await firstValueFrom(c.list(user,{page:1,unreadOnly:false,accountId:999} as {page:number;unreadOnly:boolean}));await firstValueFrom(c.count(user));await firstValueFrom(c.read(user,8));await firstValueFrom(c.readAll(user));
 expect(send.mock.calls.map(call=>call[0])).toEqual(['myNotifications','myNotificationCount','readMyNotification','readAllMyNotifications']);
 expect(send.mock.calls[0][1]).toMatchObject({actor:user,data:{page:1,unreadOnly:false}});expect(send.mock.calls[0][1].data).not.toHaveProperty('accountId');
});
