import { BookOpen, FileText, Monitor, Moon, Sun } from 'lucide-react';
import type { ThemeChoice } from './theme';

export const themeIcons = {
  system: Monitor,
  paper: FileText,
  light: Sun,
  midnight: Moon,
  sepia: BookOpen,
} satisfies Record<ThemeChoice, typeof Sun>;
