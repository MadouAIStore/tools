import { defineHazeConfig } from '@hazejs/vite'

export default defineHazeConfig({
  srcDir: '.',
  port: Number(process.env.PORT || process.env.API_PORT) || 16556,
  preset: 'node',
})
