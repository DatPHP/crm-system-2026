import { Test, TestingModule } from '@nestjs/testing';
import * as ExcelJS from 'exceljs';
import { ExportService } from './export.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  customer: { findMany: jest.fn() },
  product: { findMany: jest.fn() },
  order: { findMany: jest.fn(), findUnique: jest.fn() },
};

const createdAt = new Date('2026-01-15T10:00:00Z');

const order = {
  id: 1,
  orderCode: 'ORD-20260115-001',
  totalPrice: 1500,
  status: 'PAID',
  createdAt,
  customer: {
    fullName: 'John Doe',
    email: 'john@example.com',
    phone: '0900000000',
    address: 'HCMC',
  },
  createdBy: { name: 'Admin' },
  orderItems: [
    {
      quantity: 3,
      unitPrice: 500,
      subtotal: 1500,
      product: { title: 'iPhone', sku: 'IP-15' },
    },
  ],
};

async function readSheet(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb.worksheets[0];
}

const isPdf = (buf: Buffer) => buf.subarray(0, 5).toString() === '%PDF-';

describe('ExportService', () => {
  let service: ExportService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExportService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get(ExportService);
    jest.clearAllMocks();
  });

  it('exportCustomers() writes one row per customer with empty-string fallbacks', async () => {
    mockPrisma.customer.findMany.mockResolvedValue([
      {
        id: 1,
        fullName: 'John Doe',
        email: null,
        phone: '0900',
        address: null,
        createdAt,
        _count: { orders: 4 },
      },
    ]);

    const sheet = await readSheet(await service.exportCustomers());

    expect(sheet.rowCount).toBe(2); // header + 1
    const row = sheet.getRow(2).values as unknown[];
    expect(row).toContain('John Doe');
    expect(row).toContain('0900');
    expect(row).toContain(4);
  });

  it('exportProducts() maps category, numeric price and status', async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: 1,
        title: 'iPhone',
        sku: 'IP-15',
        price: '999.5',
        stockQuantity: 7,
        isActive: false,
        category: { name: 'Phones' },
        createdAt,
      },
      {
        id: 2,
        title: 'Case',
        sku: 'C-1',
        price: 10,
        stockQuantity: 0,
        isActive: true,
        category: null,
        createdAt,
      },
    ]);

    const sheet = await readSheet(await service.exportProducts());

    expect(sheet.rowCount).toBe(3);
    const first = sheet.getRow(2).values as unknown[];
    expect(first).toEqual(
      expect.arrayContaining(['iPhone', 'Phones', 999.5, 'Inactive']),
    );
    expect(sheet.getRow(3).values as unknown[]).toContain('Active');
  });

  it('exportOrders() writes order rows', async () => {
    mockPrisma.order.findMany.mockResolvedValue([
      order,
      {
        ...order,
        orderCode: 'ORD-2',
        status: 'WEIRD',
        customer: null,
        createdBy: null,
      },
    ]);

    const sheet = await readSheet(await service.exportOrders());

    expect(sheet.rowCount).toBe(3);
    expect(sheet.getRow(2).values as unknown[]).toEqual(
      expect.arrayContaining([
        'ORD-20260115-001',
        'John Doe',
        1,
        1500,
        'PAID',
        'Admin',
      ]),
    );
  });

  it('exportOrdersPdf() produces a PDF', async () => {
    mockPrisma.order.findMany.mockResolvedValue([
      order,
      { ...order, customer: null },
    ]);
    const buf = await service.exportOrdersPdf();
    expect(isPdf(buf)).toBe(true);
  });

  it('exportOrdersPdf() paginates long lists', async () => {
    mockPrisma.order.findMany.mockResolvedValue(
      Array.from({ length: 80 }, (_, i) => ({ ...order, id: i })),
    );
    const buf = await service.exportOrdersPdf();
    expect(isPdf(buf)).toBe(true);
    const pages = buf.toString('latin1').match(/\/Type \/Page\b/g) ?? [];
    expect(pages.length).toBeGreaterThan(1);
  });

  it('generateInvoice() produces a PDF for an existing order', async () => {
    mockPrisma.order.findUnique.mockResolvedValue(order);
    const buf = await service.generateInvoice(1);
    expect(isPdf(buf)).toBe(true);
    expect(mockPrisma.order.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1 } }),
    );
  });

  it('generateInvoice() handles missing customer/creator/product', async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...order,
      customer: null,
      createdBy: null,
      orderItems: [{ quantity: 1, unitPrice: 1, subtotal: 1, product: null }],
    });
    await expect(service.generateInvoice(1)).resolves.toBeInstanceOf(Buffer);
  });

  it('generateInvoice() throws when the order does not exist', async () => {
    mockPrisma.order.findUnique.mockResolvedValue(null);
    await expect(service.generateInvoice(999)).rejects.toThrow(
      'Order not found',
    );
  });
});
