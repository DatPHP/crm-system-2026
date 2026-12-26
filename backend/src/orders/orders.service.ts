import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { paginate } from '../common/interfaces/paginated.interface';
import { PaginationDto } from '../common/dto/pagination.dto';
import { MailService } from '../mail/mail.service';
import { CacheService } from '../cache/cache.service';
import { EventsGateway } from '../gateway/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { TenantContext } from '../tenant/tenant-context.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
    private cache: CacheService,
    private eventsGateway: EventsGateway,
    private notificationsService: NotificationsService,
    private tenantContext: TenantContext,
  ) {}

  /**
   * Mã đơn: ORD-YYYYMMDD-NNN, NNN lấy từ bộ đếm riêng của tenant
   * (tenant_sequences, tăng nguyên tử trong cùng transaction tạo đơn).
   * Không dùng count(): 2 request đồng thời sẽ ra trùng mã, và xoá đơn
   * sẽ làm mã bị dùng lại.
   */
  private async generateOrderCode(
    tx: Prisma.TransactionClient,
  ): Promise<string> {
    const tenantId = this.tenantContext.requireTenantId();
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const seq = await tx.tenantSequence.upsert({
      where: { tenantId_name: { tenantId, name: 'order' } },
      create: { tenantId, name: 'order', value: 1 },
      update: { value: { increment: 1 } },
      select: { value: true },
    });

    return `ORD-${dateStr}-${String(seq.value).padStart(3, '0')}`;
  }

  /** Tên công ty (tenant) hiện tại — dùng làm thương hiệu trong email khách hàng. */
  private async companyName(): Promise<string> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: this.tenantContext.requireTenantId() },
      select: { name: true },
    });
    return tenant?.name ?? 'CRM System';
  }

  /** customerId phải thuộc tenant hiện tại (findUnique đã được lọc tenant). */
  private async assertCustomerInTenant(
    db: Prisma.TransactionClient | PrismaService,
    customerId: number,
  ) {
    const customer = await db.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  // ─── GET ALL ───────────────────────────────────────────
  async findAll(search?: string, pagination?: PaginationDto) {
    const page = pagination?.page || 1;
    const limit = pagination?.limit || 10;
    const skip = (page - 1) * limit;

    const cacheKey = `orders:${search || 'all'}:${page}:${limit}`;

    return this.cache.getOrSet(cacheKey, CacheService.TTL.ORDERS, async () => {
      const where = search
        ? {
            OR: [
              { orderCode: { contains: search, mode: 'insensitive' as const } },
              {
                customer: {
                  fullName: { contains: search, mode: 'insensitive' as const },
                },
              },
            ],
          }
        : {};

      const [data, total] = await Promise.all([
        this.prisma.order.findMany({
          where,
          include: {
            customer: { select: { id: true, fullName: true, phone: true } },
            createdBy: { select: { id: true, name: true } },
            orderItems: {
              include: {
                product: { select: { id: true, title: true, sku: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.order.count({ where }),
      ]);

      return paginate(data, total, page, limit);
    });
  }

  // ─── GET ONE ───────────────────────────────────────────
  async findOne(id: number) {
    const cacheKey = `orders:${id}`;

    return this.cache.getOrSet(cacheKey, CacheService.TTL.ORDERS, async () => {
      const order = await this.prisma.order.findUnique({
        where: { id },
        include: {
          customer: true,
          createdBy: { select: { id: true, name: true } },
          orderItems: {
            include: { product: true },
          },
          orderHistories: {
            include: {
              createdBy: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!order) throw new NotFoundException('Order not found');
      return order;
    });
  }

  // ─── CREATE ORDER (Transaction) ────────────────────────
  async create(dto: CreateOrderDto, userId: number) {
    const order = await this.prisma.$transaction(async (tx) => {
      await this.assertCustomerInTenant(tx, dto.customerId);

      const orderItemsData: Array<{
        productId: number;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }> = [];

      let totalPrice = 0;

      for (const item of dto.items) {
        const product = await tx.product.findUnique({
          where: { id: item.productId },
        });

        if (!product) {
          throw new NotFoundException(`Product #${item.productId} not found`);
        }
        if (!product.isActive) {
          throw new BadRequestException(
            `Product "${product.title}" is inactive`,
          );
        }
        if (product.stockQuantity < item.quantity) {
          throw new BadRequestException(
            `Product "${product.title}" only has ${product.stockQuantity} in stock`,
          );
        }

        const unitPrice = Number(product.price); // ← convert Decimal → number
        const subtotal = unitPrice * item.quantity;
        totalPrice += subtotal;

        orderItemsData.push({
          productId: product.id,
          quantity: item.quantity,
          unitPrice,
          subtotal,
        });
      }

      const orderCode = await this.generateOrderCode(tx);

      const order = await tx.order.create({
        data: {
          orderCode,
          customerId: dto.customerId,
          totalPrice,
          createdById: userId,
          orderItems: {
            create: orderItemsData,
          },
        },
        include: {
          customer: true,
          orderItems: {
            include: { product: true },
          },
        },
      });

      // Trừ kho có điều kiện: chặn bán quá tồn khi 2 đơn đặt cùng lúc
      for (const item of dto.items) {
        const { count } = await tx.product.updateMany({
          where: { id: item.productId, stockQuantity: { gte: item.quantity } },
          data: { stockQuantity: { decrement: item.quantity } },
        });
        if (count !== 1) {
          throw new BadRequestException(
            `Product #${item.productId} no longer has enough stock`,
          );
        }
      }

      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          action: 'ORDER_CREATED',
          description: `Order created with ${dto.items.length} item(s), total $${totalPrice}`,
          createdById: userId,
        },
      });
      return order;
    });

    // Emit WebSocket event
    this.eventsGateway.emitOrderCreated({
      id: order.id,
      orderCode: order.orderCode,
      totalPrice: Number(order.totalPrice),
      customerName: order.customer?.fullName || '',
    });

    this.eventsGateway.emitNotification(
      `New order ${order.orderCode} created!`,
      'success',
    );

    // Tạo notification cho tất cả admins
    await this.notificationsService.createForAllAdmins({
      title: '🛒 New Order Received',
      message: `Order ${order.orderCode} from ${order.customer?.fullName} — $${Number(order.totalPrice).toLocaleString()}`,
      type: 'order_created',
      metadata: {
        orderId: order.id,
        orderCode: order.orderCode,
      },
    });

    // Gửi confirmation email (ngoài transaction)
    const fullOrder = await this.prisma.order.findUnique({
      where: { id: order.id },
      include: {
        customer: true,
        orderItems: { include: { product: true } },
      },
    });

    if (fullOrder && fullOrder.customer && fullOrder.customer.email) {
      const companyName = await this.companyName();
      this.mailService
        .sendOrderConfirmation(
          fullOrder.customer.email,
          {
            orderCode: fullOrder.orderCode,
            customerName: fullOrder.customer.fullName,
            customerEmail: fullOrder.customer.email,
            items: fullOrder.orderItems.map((item) => ({
              productTitle: item.product.title,
              quantity: item.quantity,
              unitPrice: Number(item.unitPrice),
              subtotal: Number(item.subtotal),
            })),
            totalPrice: Number(fullOrder.totalPrice),
            createdAt: fullOrder.createdAt,
          },
          companyName,
        )
        .catch(() => {});
    }

    await this.cache.del('dashboard:summary');
    await this.cache.delPattern('orders:*');
    await this.cache.delPattern('products:*');

    return order;
  }

  // ─── UPDATE ORDER ──────────────────────────────────────
  async update(id: number, dto: UpdateOrderDto, userId: number) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new NotFoundException('Order not found');

    // Không cho update order đã CANCELLED
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Cannot update a cancelled order');
    }

    // Không cho gắn đơn vào khách hàng của công ty khác
    if (dto.customerId) {
      await this.assertCustomerInTenant(this.prisma, dto.customerId);
    }

    // Hủy đơn qua PATCH phải đi qua cancel() để hoàn stock
    if (dto.status === 'CANCELLED') {
      if (dto.customerId) {
        await this.prisma.order.update({
          where: { id },
          data: { customerId: dto.customerId },
        });
      }
      await this.cancel(id, userId);
      const cancelled = await this.prisma.order.findUnique({
        where: { id },
        include: { customer: true, orderItems: { include: { product: true } } },
      });
      if (!cancelled) throw new NotFoundException('Order not found');
      return cancelled;
    }

    const updated = await this.prisma.order.update({
      where: { id },
      data: {
        ...(dto.customerId && { customerId: dto.customerId }),
        ...(dto.status && { status: dto.status }),
      },
      include: { customer: true, orderItems: { include: { product: true } } },
    });

    if (dto.status && dto.status !== order.status) {
      await this.prisma.orderHistory.create({
        data: {
          orderId: id,
          action: `STATUS_CHANGED`,
          description: `Status changed from ${order.status} to ${dto.status}`,
          createdById: userId,
        },
      });

      await this.notifyStatusChange(id, order.orderCode, dto.status);
    }

    await this.cache.del('dashboard:summary');
    await this.cache.delPattern('orders:*');

    return updated;
  }

  // ─── Thông báo đổi status: socket + notification + email ──
  private async notifyStatusChange(
    id: number,
    orderCode: string,
    status: string,
  ) {
    this.eventsGateway.emitOrderUpdated({ id, orderCode, status });

    const statusMessages: Record<string, string> = {
      PAID: '💳 Order payment confirmed',
      COMPLETED: '✅ Order completed successfully',
      CANCELLED: '❌ Order has been cancelled',
    };

    await this.notificationsService.createForAllAdmins({
      title: `Order ${orderCode} — ${status}`,
      message: statusMessages[status] || `Status changed to ${status}`,
      type: `order_${status.toLowerCase()}`,
      metadata: { orderId: id, orderCode, status },
    });

    const orderWithCustomer = await this.prisma.order.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (orderWithCustomer?.customer?.email) {
      const companyName = await this.companyName();
      this.mailService
        .sendOrderStatusUpdate(
          orderWithCustomer.customer.email,
          orderWithCustomer.customer.fullName,
          orderWithCustomer.orderCode,
          status,
          companyName,
        )
        .catch(() => {});
    }
  }

  // ─── CANCEL ORDER (hoàn stock) ─────────────────────────
  async cancel(id: number, userId: number) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { orderItems: true },
      });

      if (!order) throw new NotFoundException('Order not found');

      if (order.status === 'CANCELLED') {
        throw new BadRequestException('Order is already cancelled');
      }

      if (order.status === 'COMPLETED') {
        throw new BadRequestException('Cannot cancel a completed order');
      }

      // Hoàn stock cho từng product
      for (const item of order.orderItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stockQuantity: { increment: item.quantity } },
        });
      }

      // Update status
      const updated = await tx.order.update({
        where: { id },
        data: { status: 'CANCELLED' },
      });

      // Ghi history
      await tx.orderHistory.create({
        data: {
          orderId: id,
          action: 'ORDER_CANCELLED',
          description: 'Order cancelled and stock restored',
          createdById: userId,
        },
      });

      return updated;
    });

    await this.cache.del('dashboard:summary');
    await this.cache.delPattern('orders:*');
    await this.cache.delPattern('products:*');

    await this.notifyStatusChange(id, result.orderCode, 'CANCELLED');

    return result;
  }
}
