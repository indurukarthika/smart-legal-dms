import type { SharePermissions } from '../types';

export const DEFAULT_SHARE_PERMISSIONS_UI: SharePermissions = {
  view_case: true,
  download_documents: true,
  add_notes: true,
  upload_documents: false,
  edit_case: false,
  add_hearings: false,
  manage_status: false,
  mark_closed: false,
};
