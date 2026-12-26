import { Global, Module } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';
import { TenantContext } from './tenant-context.service';

@Global()
@Module({
  imports: [
    // Mở một AsyncLocalStorage context cho mỗi HTTP request
    ClsModule.forRoot({ global: true, middleware: { mount: true } }),
  ],
  providers: [TenantContext],
  exports: [TenantContext],
})
export class TenantModule {}
