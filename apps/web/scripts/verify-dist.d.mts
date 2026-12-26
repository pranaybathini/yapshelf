export interface DistReport {
  pages: number;
  files: number;
  bytes: number;
  jsBytes: number;
  cssBytes: number;
  fontBytes: number;
}
export const LINK_HOSTS: ReadonlySet<string>;
export function htmlProblems(html: string, siteHost: string | undefined): string[];
export function cssProblems(css: string): string[];
export function jsProblems(js: string, siteHost: string | undefined, file?: string): string[];
export function verifyDist(dist: string, siteHost?: string): Promise<DistReport>;
