#!/bin/bash
echo "🔪 Killing ports 6767 and 35729..."
lsof -ti tcp:6767  | xargs kill -9 2>/dev/null
lsof -ti tcp:35729 | xargs kill -9 2>/dev/null
sleep 0.5
echo "🚀 Starting server..."
npm run dev
