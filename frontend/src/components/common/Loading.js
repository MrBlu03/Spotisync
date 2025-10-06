import React from 'react';
import { motion } from 'framer-motion';

const Loading = ({ 
  fullscreen = false, 
  message = 'Loading...', 
  size = 'medium',
  variant = 'spinner' 
}) => {
  const sizeClasses = {
    small: 'w-4 h-4',
    medium: 'w-8 h-8',
    large: 'w-12 h-12',
    xlarge: 'w-16 h-16',
  };

  const SpinnerVariant = () => (
    <motion.div
      className={`border-2 border-gray-600 border-t-primary rounded-full ${sizeClasses[size]}`}
      animate={{ rotate: 360 }}
      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
    />
  );

  const DotsVariant = () => (
    <div className="flex gap-1">
      {[0, 1, 2].map((index) => (
        <motion.div
          key={index}
          className="w-2 h-2 bg-primary rounded-full"
          animate={{ 
            scale: [1, 1.2, 1],
            opacity: [0.5, 1, 0.5] 
          }}
          transition={{
            duration: 1,
            repeat: Infinity,
            delay: index * 0.2,
          }}
        />
      ))}
    </div>
  );

  const PulseVariant = () => (
    <motion.div
      className={`bg-primary rounded-full ${sizeClasses[size]}`}
      animate={{ 
        scale: [1, 1.2, 1],
        opacity: [0.5, 1, 0.5] 
      }}
      transition={{
        duration: 1.5,
        repeat: Infinity,
      }}
    />
  );

  const BarsVariant = () => (
    <div className="flex gap-1 items-end">
      {[0, 1, 2, 3].map((index) => (
        <motion.div
          key={index}
          className="w-1 bg-primary rounded"
          style={{ height: '16px' }}
          animate={{ 
            scaleY: [1, 2, 1] 
          }}
          transition={{
            duration: 0.8,
            repeat: Infinity,
            delay: index * 0.1,
          }}
        />
      ))}
    </div>
  );

  const MusicNotesVariant = () => (
    <div className="relative">
      <motion.div
        className="text-primary text-2xl"
        animate={{ 
          y: [0, -4, 0],
          rotate: [0, 5, 0, -5, 0] 
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
        }}
      >
        ♪
      </motion.div>
      <motion.div
        className="absolute -right-2 top-1 text-primary text-lg"
        animate={{ 
          y: [0, -2, 0],
          rotate: [0, -3, 0, 3, 0] 
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          delay: 0.3,
        }}
      >
        ♫
      </motion.div>
    </div>
  );

  const renderVariant = () => {
    switch (variant) {
      case 'dots':
        return <DotsVariant />;
      case 'pulse':
        return <PulseVariant />;
      case 'bars':
        return <BarsVariant />;
      case 'music':
        return <MusicNotesVariant />;
      default:
        return <SpinnerVariant />;
    }
  };

  const content = (
    <div className="flex flex-col items-center gap-4">
      {renderVariant()}
      {message && (
        <motion.p 
          className="text-sm text-secondary text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          {message}
        </motion.p>
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <motion.div 
        className="fixed inset-0 bg-primary bg-opacity-80 backdrop-blur-sm flex items-center justify-center z-50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1 }}
        >
          {content}
        </motion.div>
      </motion.div>
    );
  }

  return (
    <div className="flex items-center justify-center p-4">
      {content}
    </div>
  );
};

export default Loading;