import { AuditModule } from './audit/audit.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { OrgModule } from './org/org.module.js';
import { ReferenceModule } from './reference/reference.module.js';
import { UsersModule } from './users/users.module.js';

/** Phase 1 (Foundation) feature modules. */
export const FEATURE_MODULES = [UsersModule, OrgModule, ReferenceModule, CatalogModule, AuditModule];
