import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class FileService {
  private readonly uploadPath: string;

  constructor(private configService: ConfigService) {
    this.uploadPath =
      this.configService.get<string>('UPLOAD_DEST') || './uploads';
    this.ensureUploadDirectories();
  }

  private ensureUploadDirectories() {
    const directories = [
      this.uploadPath,
      path.join(this.uploadPath, 'photos', 'original'),
      path.join(this.uploadPath, 'photos', 'thumbnail'),
      path.join(this.uploadPath, 'photos', 'watermark'),
    ];

    directories.forEach((dir) => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });
  }

  async processPhotoUpload(file: Express.Multer.File): Promise<{
    filename: string;
    originalPath: string;
    thumbnailPath: string;
    watermarkPath: string;
    fileSize: number;
    mimeType: string;
    width: number;
    height: number;
  }> {
    const filename = `${uuidv4()}_${file.originalname}`;
    const originalPath = path.join('photos', 'original', filename);
    const thumbnailPath = path.join('photos', 'thumbnail', `thumb_${filename}`);
    const watermarkPath = path.join('photos', 'watermark', `wm_${filename}`);

    const originalFullPath = path.join(this.uploadPath, originalPath);
    const thumbnailFullPath = path.join(this.uploadPath, thumbnailPath);
    const watermarkFullPath = path.join(this.uploadPath, watermarkPath);

    try {
      // Save original file
      fs.writeFileSync(originalFullPath, file.buffer);

      // Get image metadata
      const metadata = await sharp(file.buffer).metadata();

      // Create thumbnail (max 400px width)
      await sharp(file.buffer)
        .resize(400, null, { withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toFile(thumbnailFullPath);

      // Create watermarked version (max 800px width with watermark)
      await sharp(file.buffer)
        .resize(800, null, { withoutEnlargement: true })
        .composite([
          {
            input: Buffer.from(this.generateWatermarkSvg()),
            gravity: 'southeast',
          },
        ])
        .jpeg({ quality: 85 })
        .toFile(watermarkFullPath);

      return {
        filename,
        originalPath,
        thumbnailPath,
        watermarkPath,
        fileSize: file.size,
        mimeType: file.mimetype,
        width: metadata.width,
        height: metadata.height,
      };
    } catch {
      // Clean up files if error occurred
      [originalFullPath, thumbnailFullPath, watermarkFullPath].forEach(
        (filePath) => {
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        },
      );
      throw new BadRequestException('Error processing image file');
    }
  }

  private generateWatermarkSvg(): string {
    return `
      <svg width="200" height="60" xmlns="http://www.w3.org/2000/svg">
        <text x="10" y="40" font-family="Arial" font-size="24" fill="rgba(255,255,255,0.7)" stroke="rgba(0,0,0,0.3)" stroke-width="1">
          RF Photography
        </text>
      </svg>
    `;
  }

  getFilePath(relativePath: string): string {
    return path.join(this.uploadPath, relativePath);
  }

  deleteFile(relativePath: string): void {
    const fullPath = path.join(this.uploadPath, relativePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
}
