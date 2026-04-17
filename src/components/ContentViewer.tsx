import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, FileText, Download, Copy, Check } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

interface ContentViewerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  content: string;
  type: string;
}

export const ContentViewer: React.FC<ContentViewerProps> = ({ isOpen, onClose, title, content, type }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const element = document.createElement("a");
    const file = new Blob([content], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = `${title.replace(/\s+/g, '_').toLowerCase()}.md`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-4xl h-[85vh] bg-[var(--bg-deep)] border border-[var(--accent-dim)] flex flex-col shadow-[0_0_100px_rgba(0,242,255,0.15)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-[var(--accent-dim)] bg-black/40">
              <div className="flex items-center gap-4">
                <div className="p-2 border border-[var(--accent-cyan)] bg-[var(--accent-cyan)]/10">
                  <FileText className="w-5 h-5 text-[var(--accent-cyan)]" />
                </div>
                <div>
                  <h2 className="text-lg font-bold uppercase tracking-widest text-[var(--accent-cyan)]">{title}</h2>
                  <div className="text-[10px] uppercase tracking-[2px] text-[var(--text-dim)]">Type: {type}</div>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="p-2 border border-[var(--accent-dim)] hover:border-[var(--accent-cyan)] hover:text-[var(--accent-cyan)] transition-all flex items-center gap-2 px-4 text-[10px] uppercase tracking-widest"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={handleDownload}
                  className="p-2 border border-[var(--accent-dim)] hover:border-[var(--accent-cyan)] hover:text-[var(--accent-cyan)] transition-all flex items-center gap-2 px-4 text-[10px] uppercase tracking-widest"
                >
                  <Download className="w-3 h-3" />
                  Download
                </button>
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-red-500/20 hover:text-red-500 transition-all ml-4"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar bg-black/20">
              <div className="max-w-3xl mx-auto prose prose-invert prose-cyan">
                <div className="markdown-body">
                  <ReactMarkdown>{content}</ReactMarkdown>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[var(--accent-dim)] bg-black/40 flex justify-between items-center px-8">
              <div className="text-[10px] uppercase tracking-[3px] text-[var(--text-dim)]">SUSAN Content Generation Module</div>
              <div className="flex gap-4">
                <div className="w-2 h-2 rounded-full bg-[var(--accent-cyan)] animate-pulse" />
                <div className="w-2 h-2 rounded-full bg-[var(--accent-cyan)] animate-pulse delay-75" />
                <div className="w-2 h-2 rounded-full bg-[var(--accent-cyan)] animate-pulse delay-150" />
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
