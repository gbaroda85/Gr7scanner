import React from 'react';
import { Camera } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';

export function FAB() {
  return (
    <Link href="/scan" className="fixed bottom-20 right-6 md:bottom-8 md:right-8 z-50">
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[var(--neon-purple)] to-[var(--neon-cyan)] text-white shadow-[0_0_20px_rgba(124,58,237,0.5)] focus:outline-none"
        aria-label="New Scan"
      >
        <Camera size={28} />
        
        {/* Pulse effect */}
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.5, 0, 0.5],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className="absolute inset-0 rounded-full border-2 border-white/30"
        />
      </motion.button>
    </Link>
  );
}
