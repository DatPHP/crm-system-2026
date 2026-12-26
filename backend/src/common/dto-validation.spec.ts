import {
  ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { CreateOrderDto } from '../orders/dto/create-order.dto';
import { UpdateOrderDto } from '../orders/dto/update-order.dto';
import { RegisterDto } from '../auth/dto/register.dto';
import { ResetPasswordDto } from '../auth/dto/reset-password.dto';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { PaginationDto } from './dto/pagination.dto';

// Cùng cấu hình với main.ts
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

const validate = (metatype: ArgumentMetadata['metatype'], value: unknown) =>
  pipe.transform(value, { type: 'body', metatype });

async function errorsOf(
  metatype: ArgumentMetadata['metatype'],
  value: unknown,
): Promise<string[]> {
  try {
    await validate(metatype, value);
    return [];
  } catch (e) {
    expect(e).toBeInstanceOf(BadRequestException);
    const res = (e as BadRequestException).getResponse() as {
      message: string[];
    };
    return res.message;
  }
}

describe('DTO validation (global ValidationPipe config)', () => {
  describe('RegisterDto', () => {
    const valid = { name: 'A', email: 'a@b.com', password: 'secret1' };

    it('accepts a valid payload', async () => {
      await expect(errorsOf(RegisterDto, valid)).resolves.toEqual([]);
    });

    it('rejects a client-supplied role (cannot self-assign ADMIN)', async () => {
      const errors = await errorsOf(RegisterDto, { ...valid, role: 'ADMIN' });
      expect(errors).toContain('property role should not exist');
    });

    it('rejects bad email and short password', async () => {
      const errors = await errorsOf(RegisterDto, {
        name: 'A',
        email: 'not-an-email',
        password: '123',
      });
      expect(errors).toEqual(
        expect.arrayContaining([
          'email must be an email',
          'password must be longer than or equal to 6 characters',
        ]),
      );
    });
  });

  it('ResetPasswordDto requires token and 6+ char password', async () => {
    const errors = await errorsOf(ResetPasswordDto, { newPassword: '1' });
    expect(errors).toEqual(
      expect.arrayContaining([
        'token must be a string',
        'newPassword must be longer than or equal to 6 characters',
      ]),
    );
  });

  describe('CreateOrderDto', () => {
    it('accepts a valid order', async () => {
      await expect(
        errorsOf(CreateOrderDto, {
          customerId: 1,
          items: [{ productId: 1, quantity: 2 }],
        }),
      ).resolves.toEqual([]);
    });

    it('rejects an order with no items', async () => {
      const errors = await errorsOf(CreateOrderDto, {
        customerId: 1,
        items: [],
      });
      expect(errors).toContain('items must contain at least 1 elements');
    });

    it('validates nested items', async () => {
      const errors = await errorsOf(CreateOrderDto, {
        customerId: 1,
        items: [{ productId: 'x', quantity: 0 }],
      });
      expect(errors).toEqual(
        expect.arrayContaining([
          'items.0.productId must be an integer number',
          'items.0.quantity must not be less than 1',
        ]),
      );
    });

    it('rejects client-supplied price fields', async () => {
      const errors = await errorsOf(CreateOrderDto, {
        customerId: 1,
        items: [{ productId: 1, quantity: 1 }],
        totalPrice: 0,
      });
      expect(errors).toContain('property totalPrice should not exist');
    });
  });

  it('UpdateOrderDto only accepts known statuses', async () => {
    const errors = await errorsOf(UpdateOrderDto, { status: 'SHIPPED' });
    expect(errors.join()).toMatch(/status must be one of/);
  });

  it('CreateProductDto rejects negative price and stock', async () => {
    const errors = await errorsOf(CreateProductDto, {
      title: 'X',
      sku: 'X-1',
      price: -1,
      stockQuantity: -5,
      categoryId: 1,
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        'price must not be less than 0',
        'stockQuantity must not be less than 0',
      ]),
    );
  });

  describe('PaginationDto', () => {
    it('coerces query strings to numbers', async () => {
      const result = (await pipe.transform(
        { page: '2', limit: '50' },
        { type: 'query', metatype: PaginationDto },
      )) as PaginationDto;
      expect(result).toEqual({ page: 2, limit: 50 });
    });

    it('applies defaults', async () => {
      const result = (await pipe.transform(
        {},
        { type: 'query', metatype: PaginationDto },
      )) as PaginationDto;
      expect(result).toEqual({ page: 1, limit: 10 });
    });

    it('caps limit at 100 and page at >= 1', async () => {
      const errors = await errorsOf(PaginationDto, { page: 0, limit: 101 });
      expect(errors).toEqual(
        expect.arrayContaining([
          'page must not be less than 1',
          'limit must not be greater than 100',
        ]),
      );
    });
  });
});
