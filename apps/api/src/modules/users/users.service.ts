import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { UserLanguage } from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../database/prisma.service';
import { S3StorageService } from '../storage/storage.service';
import { UpdateProfileDto } from './update-profile.dto';

const allowedAvatarFormats = new Set(['jpeg', 'png', 'webp']);
const avatarPixelLimit = 40_000_000;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        avatarKey: true,
        language: true,
        deletionRequestedAt: true,
      },
    });
    if (!user) throw new NotFoundException('User profile not found');
    return this.toProfileResponse(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: {
      name?: string;
      phone?: string | null;
      language?: UserLanguage;
    } = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.phone !== undefined) data.phone = dto.phone?.trim() || null;
    if (dto.language !== undefined) data.language = dto.language;
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('At least one profile field is required');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        avatarKey: true,
        language: true,
        deletionRequestedAt: true,
      },
    });
    return this.toProfileResponse(user);
  }

  async uploadAvatar(userId: string, input: Buffer) {
    if (input.length === 0) {
      throw new BadRequestException('An image file is required');
    }

    let format: string | undefined;
    try {
      const metadata = await sharp(input, {
        limitInputPixels: avatarPixelLimit,
        animated: false,
      }).metadata();
      format = metadata.format;
      if (
        !allowedAvatarFormats.has(format ?? '') ||
        !metadata.width ||
        !metadata.height
      ) {
        throw new BadRequestException('Upload a JPEG, PNG, or WebP image');
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('The uploaded file is not a valid image');
    }

    let image: Buffer;
    try {
      image = await sharp(input, {
        limitInputPixels: avatarPixelLimit,
        animated: false,
      })
        .rotate()
        .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException(
        'The uploaded image could not be processed',
      );
    }

    const previous = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarKey: true },
    });
    if (!previous) throw new NotFoundException('User profile not found');

    const key = `avatars/${userId}/${randomUUID()}.webp`;
    await this.storage.putPrivateObject(key, image, 'image/webp');
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarKey: key },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        avatarKey: true,
        language: true,
        deletionRequestedAt: true,
      },
    });
    if (previous.avatarKey) {
      await this.storage.deletePrivateObject(previous.avatarKey);
    }
    return this.toProfileResponse(user);
  }

  async requestAccountDeletion(userId: string) {
    await this.prisma.user.updateMany({
      where: { id: userId, deletionRequestedAt: null },
      data: { deletionRequestedAt: new Date() },
    });
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { deletionRequestedAt: true },
    });
    if (!user) throw new NotFoundException('User profile not found');
    return { deletionRequestedAt: user.deletionRequestedAt };
  }

  private async toProfileResponse(user: {
    id: string;
    email: string | null;
    name: string | null;
    phone: string | null;
    avatarUrl: string | null;
    avatarKey: string | null;
    language: UserLanguage;
    deletionRequestedAt: Date | null;
  }) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      avatarUrl: user.avatarKey
        ? await this.storage.getPrivateObjectUrl(user.avatarKey)
        : user.avatarUrl,
      language: user.language,
      deletionRequestedAt: user.deletionRequestedAt,
    };
  }
}
