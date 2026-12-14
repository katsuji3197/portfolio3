/**
 * MicroCMS の projects には下書き以外の公開/非公開フィールドがない。
 * 管理画面では公開のまま、サイトの一覧・API・詳細・sitemap には出さない slug。
 */
const PRIVATE_PROJECT_IDS = new Set(['luminiscape']);

export function isPrivateProjectId(id: string | null | undefined): boolean {
  if (!id) return false;
  return PRIVATE_PROJECT_IDS.has(id.trim().toLowerCase());
}
