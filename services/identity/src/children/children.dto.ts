import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AVATARS,
  CONSENT_TYPES,
  INTERESTS,
  PIN_LENGTH,
  PIN_PICTURES,
  SCHOOL_GRADES,
  type Avatar,
  type Interest,
  type PinPicture,
  type SchoolGrade,
} from '@masaqy/contracts';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

// letters (any script), spaces, hyphen, apostrophe; no digits, no markup, no emails or phone numbers
const DISPLAY_NAME = /^[\p{L}\p{M}][\p{L}\p{M} '-]*$/u;

export class CreateChildDto {
  @ApiProperty({ example: 'سارة', description: 'first name or a nickname only' })
  @Transform(trim)
  @IsString()
  @Length(1, 40)
  @Matches(DISPLAY_NAME, { message: 'displayName may contain letters and spaces only' })
  displayName!: string;

  @ApiProperty({ example: 2017, description: 'birth year only; the full date is never collected' })
  @IsInt()
  birthYear!: number;

  @ApiPropertyOptional({ enum: SCHOOL_GRADES })
  @IsOptional()
  @IsIn(SCHOOL_GRADES)
  schoolGrade?: SchoolGrade;

  @ApiProperty({ enum: INTERESTS, isArray: true })
  @IsArray()
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsIn(INTERESTS, { each: true })
  interests!: Interest[];

  @ApiProperty({ enum: AVATARS })
  @IsIn(AVATARS)
  avatar!: Avatar;
}

export class UpdateChildDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 40)
  @Matches(DISPLAY_NAME, { message: 'displayName may contain letters and spaces only' })
  displayName?: string;

  @ApiPropertyOptional({ description: 'Name printed on certificates; empty = the display name' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(0, 80)
  @Matches(/^$|^[\p{L}\p{M}][\p{L}\p{M} '-]*$/u, {
    message: 'certificateName may contain letters and spaces only',
  })
  certificateName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  birthYear?: number;

  @ApiPropertyOptional({ enum: SCHOOL_GRADES, nullable: true })
  @IsOptional()
  @IsIn([...SCHOOL_GRADES, null])
  schoolGrade?: SchoolGrade | null;

  @ApiPropertyOptional({ enum: INTERESTS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsIn(INTERESTS, { each: true })
  interests?: Interest[];

  @ApiPropertyOptional({ enum: AVATARS })
  @IsOptional()
  @IsIn(AVATARS)
  avatar?: Avatar;
}

export class PinDto {
  @ApiProperty({ enum: PIN_PICTURES, isArray: true, minItems: PIN_LENGTH, maxItems: PIN_LENGTH })
  @IsArray()
  @ArrayMinSize(PIN_LENGTH)
  @ArrayMaxSize(PIN_LENGTH)
  @IsIn(PIN_PICTURES, { each: true })
  pin!: PinPicture[];
}

export class ConsentsDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() PUBLISH_NAME?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() PUBLISH_IMAGE?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() PUBLISH_VOICE?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() PUBLISH_WORK?: boolean;
}
export const CONSENT_KEYS = CONSENT_TYPES;

export class ChildLoginDto {
  @ApiProperty({ example: 'blue-fox-42' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Matches(/^[a-z]+-[a-z]+-[0-9]{2,4}$/, { message: 'username looks like blue-fox-42' })
  username!: string;

  @ApiProperty({ enum: PIN_PICTURES, isArray: true })
  @IsArray()
  @ArrayMinSize(PIN_LENGTH)
  @ArrayMaxSize(PIN_LENGTH)
  @IsIn(PIN_PICTURES, { each: true })
  pin!: PinPicture[];
}
