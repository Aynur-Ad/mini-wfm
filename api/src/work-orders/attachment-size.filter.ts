import { ArgumentsHost, Catch, PayloadTooLargeException } from '@nestjs/common';
import type { ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
@Catch(PayloadTooLargeException)
export class AttachmentSizeFilter implements ExceptionFilter {
  catch(_error: PayloadTooLargeException, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(400)
      .json({ statusCode: 400, message: 'Dosya en fazla 5 MB olabilir' });
  }
}
