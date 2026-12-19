import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { MobileBottomNav } from '../components/MobileBottomNav';

export function CustomerLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--vk-bg)] text-[var(--vk-ink)] transition-colors pb-14 lg:pb-0">
      <Navbar />
      <main className="flex-1 vk-stitch-container">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
