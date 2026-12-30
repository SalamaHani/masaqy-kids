import { SetMetadata } from '@nestjs/common';

/** Metadata key read by every service's auth guard. */
export const IS_PUBLIC_KEY = 'masaqy:public';

/** Marks a controller or route as reachable without an access token. Deny is the default. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
