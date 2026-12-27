import type { LabCatalogItem } from './types';
import { getSubjectCatalogSync } from './manifest';

export const NGU_VAN_LABS: LabCatalogItem[] = getSubjectCatalogSync('ngu_van');
