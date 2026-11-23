import type { LucideIcon } from 'lucide-react-native';
import { Ban, Dices, Gamepad2, MessageCircle, Newspaper, Film, ShoppingBag, Smartphone } from 'lucide-react-native';

// Domain lists ported verbatim from focus-mode-web/lib/categories.js — same 8 categories,
// same counts (9/8/4/48/7/7/6/6), so "quick add" behaves identically to the website's.
// Icon/tint are app-only (the website uses plain emoji); colors are decorative, not a
// shared design token, so they live here rather than theme/colors.ts.
export type Category = {
  id: string;
  name: string;
  badgeCode: string;
  Icon: LucideIcon;
  tint: string;
  tintBg: string;
  sites: string[];
};

export const CATEGORIES: Category[] = [
  {
    id: 'social',
    name: 'Social Media',
    badgeCode: 'SM',
    Icon: MessageCircle,
    tint: '#7c3aed',
    tintBg: '#ede9fe',
    sites: [
      'facebook.com',
      'instagram.com',
      'x.com',
      'twitter.com',
      'snapchat.com',
      'linkedin.com',
      'pinterest.com',
      'threads.net',
      'sharechat.com',
    ],
  },
  {
    id: 'video',
    name: 'Video & Streaming',
    badgeCode: 'VS',
    Icon: Film,
    tint: '#2563eb',
    tintBg: '#dbeafe',
    sites: ['youtube.com', 'netflix.com', 'primevideo.com', 'hotstar.com', 'jiocinema.com', 'sonyliv.com', 'zee5.com', 'twitch.tv'],
  },
  {
    id: 'reels',
    name: 'Reels & Shorts',
    badgeCode: 'RS',
    Icon: Smartphone,
    tint: '#db2777',
    tintBg: '#fce7f3',
    // Blocking only works at the domain level, so this blocks all of youtube/instagram/facebook,
    // not just their short-form sections — same caveat as the website's version of this category.
    sites: ['youtube.com', 'instagram.com', 'facebook.com', 'tiktok.com'],
  },
  {
    id: 'adult',
    name: 'Adult Content (18+)',
    badgeCode: '18+',
    Icon: Ban,
    tint: '#dc2626',
    tintBg: '#fee2e2',
    sites: [
      '4tube.com',
      'ashemaletube.com',
      'beeg.com',
      'bongacams.com',
      'brazzers.com',
      'cam4.com',
      'camsoda.com',
      'chaturbate.com',
      'drtuber.com',
      'e-hentai.org',
      'eporner.com',
      'fapdu.com',
      'flirt4free.com',
      'fuq.com',
      'hqporner.com',
      'javhd.com',
      'javlibrary.com',
      'javmost.com',
      'livejasmin.com',
      'manyvids.com',
      'missav.com',
      'motherless.com',
      'myfreecams.com',
      'nhentai.net',
      'porn.com',
      'porndig.com',
      'porngo.com',
      'pornhd.com',
      'pornhub.com',
      'pornone.com',
      'pornoxo.com',
      'porntrex.com',
      'pornzog.com',
      'redtube.com',
      'rule34.xxx',
      'sex.com',
      'spankbang.com',
      'stripchat.com',
      'thumbzilla.com',
      'tnaflix.com',
      'tube8.com',
      'xhamster.com',
      'xnxx.com',
      'xvideos.com',
      'xxxbunker.com',
      'xxxfiles.com',
      'yespornplease.com',
      'youporn.com',
    ],
  },
  {
    id: 'gaming',
    name: 'Gaming',
    badgeCode: 'GM',
    Icon: Gamepad2,
    tint: '#7c3aed',
    tintBg: '#ede9fe',
    sites: ['roblox.com', 'steampowered.com', 'epicgames.com', 'poki.com', 'crazygames.com', 'miniclip.com', 'chess.com'],
  },
  {
    id: 'news',
    name: 'News',
    badgeCode: 'NW',
    Icon: Newspaper,
    tint: '#334155',
    tintBg: '#f1f5f9',
    sites: ['ndtv.com', 'timesofindia.indiatimes.com', 'indianexpress.com', 'hindustantimes.com', 'aajtak.in', 'bbc.com', 'cnn.com'],
  },
  {
    id: 'shopping',
    name: 'Shopping',
    badgeCode: 'SH',
    Icon: ShoppingBag,
    tint: '#ea580c',
    tintBg: '#ffedd5',
    sites: ['amazon.in', 'flipkart.com', 'myntra.com', 'meesho.com', 'ajio.com', 'nykaa.com'],
  },
  {
    id: 'gambling',
    name: 'Gambling & Betting',
    badgeCode: 'GB',
    Icon: Dices,
    tint: '#0d9488',
    tintBg: '#ccfbf1',
    sites: ['dream11.com', 'my11circle.com', 'bet365.com', '1xbet.com', 'stake.com', 'rummycircle.com'],
  },
];

export const CATEGORIES_BY_ID: Record<string, Category> = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));
