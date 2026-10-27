
'use client';

import * as React from 'react';

function ClockBase() {
    const [time, setTime] = React.useState('');
    const [isClient, setIsClient] = React.useState(false);

    React.useEffect(() => {
        setIsClient(true);
        const updateClock = () => {
            const now = new Date();
            // Directly format the time to IST with AM/PM
            const istTime = now.toLocaleTimeString('en-US', {
                timeZone: 'Asia/Kolkata',
                hour: 'numeric',
                minute: 'numeric',
                second: 'numeric',
                hour12: true,
            });
            setTime(`${istTime} IST`);
        };

        updateClock();
        const timerId = setInterval(updateClock, 1000);
        return () => clearInterval(timerId);
    }, []);

    if (!isClient) {
        return null;
    }

    return (
        <div className="hidden items-center gap-2 text-lg font-medium md:flex">
            <span>{time}</span>
        </div>
    );
}

export const Clock = React.memo(ClockBase);

