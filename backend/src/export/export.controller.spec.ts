import { Response } from 'express';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function makeRes() {
  const res = { setHeader: jest.fn(), send: jest.fn() };
  return { res, typed: res as unknown as Response };
}

describe('ExportController', () => {
  const buffer = Buffer.from('file');
  const service = {
    exportCustomers: jest.fn().mockResolvedValue(buffer),
    exportProducts: jest.fn().mockResolvedValue(buffer),
    exportOrders: jest.fn().mockResolvedValue(buffer),
    exportOrdersPdf: jest.fn().mockResolvedValue(buffer),
    generateInvoice: jest.fn().mockResolvedValue(buffer),
  };
  const controller = new ExportController(service as unknown as ExportService);

  it.each([
    ['exportCustomers', 'customers.xlsx'],
    ['exportProducts', 'products.xlsx'],
    ['exportOrders', 'orders.xlsx'],
  ] as const)('%s() sends an xlsx attachment', async (method, filename) => {
    const { res, typed } = makeRes();
    await controller[method](typed);

    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', XLSX);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      `attachment; filename=${filename}`,
    );
    expect(res.send).toHaveBeenCalledWith(buffer);
  });

  it('exportOrdersPdf() sends a PDF attachment', async () => {
    const { res, typed } = makeRes();
    await controller.exportOrdersPdf(typed);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'application/pdf',
    );
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename=orders.pdf',
    );
    expect(res.send).toHaveBeenCalledWith(buffer);
  });

  it('generateInvoice() names the file after the order id', async () => {
    const { res, typed } = makeRes();
    await controller.generateInvoice(42, typed);
    expect(service.generateInvoice).toHaveBeenCalledWith(42);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename=invoice-42.pdf',
    );
  });
});
