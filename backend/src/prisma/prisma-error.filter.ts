import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientValidationError)
export class PrismaErrorFilter implements ExceptionFilter {
  catch(
    error: Prisma.PrismaClientKnownRequestError | Prisma.PrismaClientValidationError,
    host: ArgumentsHost,
  ) {
    const code = 'code' in error ? error.code : '';
    const status = ['P2002', 'P2003', 'P2034'].includes(code) ? 409 : code === 'P2025' ? 404 : 500;
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, message: 'Não foi possível concluir a operação.' });
  }
}
