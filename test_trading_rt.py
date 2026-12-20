import asyncio
import json
import os
import sys
from datetime import datetime
import websockets

# Binance WebSocket Stream URL for BTCUSDT 24hr rolling window ticker statistics
STREAM_URL = "wss://stream.binance.com:9443/ws/btcusdt@ticker"

# ANSI color codes for terminal highlighting
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
CYAN = "\033[96m"
RESET = "\033[0m"
BOLD = "\033[1m"

# Enable color formatting on Windows cmd/powershell
if os.name == 'nt':
    os.system('color')

async def stream_binance_data():
    print(f"{CYAN}{BOLD}=== Binance Real-Time BTCUSDT Ticker Stream ==={RESET}")
    print(f"Connecting to: {STREAM_URL}")
    
    last_price = None

    while True:
        try:
            async with websockets.connect(STREAM_URL) as websocket:
                print(f"{GREEN}Connected successfully to Binance WebSocket!{RESET}")
                print(f"{YELLOW}Press Ctrl+C to stop streaming.{RESET}\n")
                
                # Print header for columns
                print(f"{'Time':<12} | {'Price (USDT)':<15} | {'24h Change (%)':<15} | {'24h Volume (BTC)':<18} | {'Direction':<10}")
                print("-" * 75)
                
                while True:
                    message = await websocket.recv()
                    data = json.loads(message)
                    
                    # Parse relevant fields from the 24hrTicker stream payload
                    # Ref: https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md
                    symbol = data.get("s")
                    current_price = float(data.get("c", 0))
                    price_change_pct = float(data.get("P", 0))
                    volume = float(data.get("v", 0))
                    event_time = data.get("E")
                    
                    # Convert event time from milliseconds to readable time
                    time_str = datetime.fromtimestamp(event_time / 1000.0).strftime('%H:%M:%S')
                    
                    # Determine price direction indicator
                    direction = ""
                    color = RESET
                    if last_price is not None:
                        if current_price > last_price:
                            direction = "▲ UP"
                            color = GREEN
                        elif current_price < last_price:
                            direction = "▼ DOWN"
                            color = RED
                        else:
                            direction = "═ NO CHG"
                            color = RESET
                    else:
                        direction = "══ START"
                        color = YELLOW
                    
                    last_price = current_price
                    
                    # Color coding for 24h change percent
                    pct_color = GREEN if price_change_pct >= 0 else RED
                    
                    # Print formatted ticker row
                    print(
                        f"{time_str:<12} | "
                        f"{color}{current_price:>15.2f}{RESET} | "
                        f"{pct_color}{price_change_pct:>+14.2f}%{RESET} | "
                        f"{volume:>18.3f} | "
                        f"{color}{direction:<10}{RESET}"
                    )
                    
        except websockets.exceptions.ConnectionClosed:
            print(f"\n{RED}Warning: Connection closed by server. Reconnecting in 3 seconds...{RESET}")
            await asyncio.sleep(3)
        except Exception as e:
            print(f"\n{RED}Error occurred: {e}. Reconnecting in 3 seconds...{RESET}")
            await asyncio.sleep(3)

if __name__ == "__main__":
    try:
        asyncio.run(stream_binance_data())
    except KeyboardInterrupt:
        print(f"\n{YELLOW}Streaming stopped by user. Goodbye!{RESET}")
        sys.exit(0)
