export function PlayforgeLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="40" height="40" rx="10" fill="#20242C" stroke="#FF812E" strokeWidth="2" />
        {/* Forge Spark Flame */}
        <path
          d="M20 7C24 12.5 27.5 16 25 22.5C23.7 25.7 17.8 26.8 15.8 23.2C13.8 19.6 16.8 13.5 20 7Z"
          fill="#FF812E"
        />
        <path
          d="M20.2 13.5C22 16.8 23.6 18.8 22.2 22C21.4 23.8 18.7 24 18 21.8C17.3 19.6 18.8 16.5 20.2 13.5Z"
          fill="#FDE047"
        />
        {/* Forge Anvil Base */}
        <path d="M9 27H31L28.5 32.5H11.5L9 27Z" fill="#F5F6F8" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-lg font-extrabold tracking-tight text-[#F5F6F8]">
            PLAY<span className="text-[#FF812E]">FORGE</span>
          </span>
          <span className="text-[10px] font-medium tracking-wider text-[#A6B0C3]">
            THAI DIGITAL GAMES
          </span>
        </span>
      )}
    </span>
  );
}

export function WindowsIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path d="M1 2.5L7.3 1.6V7.5H1V2.5ZM8.2 1.5L15 0.5V7.5H8.2V1.5ZM1 8.4H7.3V14.3L1 13.4V8.4ZM8.2 8.4H15V15.4L8.2 14.4V8.4Z" />
    </svg>
  );
}

export function WebIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <path d="M1.8 8H14.2M8 1.5C9.9 3.6 9.9 12.4 8 14.5C6.1 12.4 6.1 3.6 8 1.5Z" />
    </svg>
  );
}

export function PlayIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 2.5L13.5 8L4 13.5V2.5Z" />
    </svg>
  );
}
