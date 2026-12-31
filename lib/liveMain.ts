'use client';
import { createContext } from 'react';

/** ライブ・試合のページで、いま館内のトイレを大きく出しているか（公演中・運営者の依頼 2026-12-31）。LivePage が渡し、EventLive が館内図を開いておく */
export const LiveMain = createContext(false);
