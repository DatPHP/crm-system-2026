import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './http-exception.filter';

function makeHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ url: '/api/orders/1' }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('uses status and message from an HttpException', () => {
    const { host, status, json } = makeHost();
    filter.catch(new NotFoundException('Order not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      message: 'Order not found',
      timestamp: expect.any(String),
      path: '/api/orders/1',
    });
  });

  it('keeps validation message arrays', () => {
    const { host, json } = makeHost();
    filter.catch(
      new BadRequestException([
        'name should not be empty',
        'price must be a number',
      ]),
      host,
    );
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: ['name should not be empty', 'price must be a number'],
      }),
    );
  });

  it('falls back to exception.message when response is a string', () => {
    const { host, json } = makeHost();
    filter.catch(new HttpException('Teapot', 418), host);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 418, message: 'Teapot' }),
    );
  });

  it('hides details of unknown errors behind a 500', () => {
    const { host, status, json } = makeHost();
    filter.catch(new Error('connection string leaked'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'Internal server error',
      }),
    );
  });
});
