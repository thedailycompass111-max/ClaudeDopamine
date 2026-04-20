import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const TSUNAMI_IMG = "https://static.prod-images.emergentagent.com/jobs/d0a8ee61-2143-4eb6-abae-fbeace43a1d5/images/babdb936a8585893bfb96ecc04aba3a460822746b1b2ffa543d16030d95522d4.png";

export default function TsunamiUnlock({ nextTask }) {
  const [stage, setStage] = useState(0); // 0=flash, 1=tsunami, 2=reveal

  useEffect(() => {
    const t1 = setTimeout(() => setStage(1), 400);
    const t2 = setTimeout(() => setStage(2), 1600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-void text-white" data-testid="tsunami-unlock">
      <AnimatePresence>
        {stage >= 0 && stage < 2 && (
          <motion.div
            key="flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0.6] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
            className="absolute inset-0 bg-signal"
          />
        )}
        {stage >= 1 && (
          <motion.img
            key="img"
            src={TSUNAMI_IMG}
            alt=""
            initial={{ scale: 0, opacity: 0, rotate: -5 }}
            animate={{ scale: [0, 1.2, 1.5, 1.3], opacity: 1, rotate: 0 }}
            transition={{ duration: 1.4, ease: [0.175, 0.885, 0.32, 1.275] }}
            className="absolute inset-0 w-full h-full object-cover mix-blend-screen"
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={stage < 2 ? { x: [0, -8, 8, -6, 6, 0], y: [0, 4, -4, 3, -3, 0] } : {}}
        transition={{ duration: 0.6, repeat: stage < 2 ? Infinity : 0 }}
        className="relative z-10 text-center px-6"
      >
        <AnimatePresence mode="wait">
          {stage < 2 ? (
            <motion.div
              key="unlock-txt"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="label-tag text-white mb-3">TASK COMPLETE</div>
              <h1 className="font-display text-6xl md:text-9xl font-black uppercase leading-[0.85] tracking-tighter">
                DOPAMINE<br/>
                <span className="text-white">TSUNAMI.</span>
              </h1>
            </motion.div>
          ) : (
            <motion.div
              key="next-task"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.6 }}
              className="bg-black/70 backdrop-blur brutal-border border-white p-8 max-w-lg"
            >
              <div className="label-tag text-signal mb-3">LOCK BROKEN // NEXT TASK REVEALED</div>
              <div className="font-display text-2xl md:text-4xl font-black uppercase leading-tight" data-testid="unlocked-next-task">
                {nextTask?.text || "Day complete."}
              </div>
              <div className="mt-3 label-tag text-white/60">{nextTask?.energy || ""} ENERGY</div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
