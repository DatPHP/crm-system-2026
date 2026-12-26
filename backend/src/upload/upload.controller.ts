import {
  BadRequestException,
  Controller,
  Post,
  Delete,
  Param,
  ParseIntPipe,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { JwtAuthGuard } from '../guards/jwt.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';

@ApiTags('Upload')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN') // sửa ảnh sản phẩm = sửa sản phẩm → chỉ ADMIN+
@Controller('upload')
export class UploadController {
  constructor(private uploadService: UploadService) {}

  @Post('products/:id/image')
  @ApiOperation({ summary: 'Upload product image to Cloudinary' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
    }),
  )
  uploadProductImage(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('File is required');
    return this.uploadService.uploadProductImage(
      id,
      file.buffer,
      file.mimetype,
    );
  }

  @Delete('products/:id/image')
  @ApiOperation({ summary: 'Delete product image from Cloudinary' })
  deleteProductImage(@Param('id', ParseIntPipe) id: number) {
    return this.uploadService.deleteProductImage(id);
  }
}
