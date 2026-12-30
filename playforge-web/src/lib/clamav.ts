import { createConnection } from "node:net";

export function scanFile(data: Buffer, host: string, port = Number(process.env.CLAMAV_PORT || 3310)) {
  return new Promise<"clean" | "infected">((resolve, reject) => {
    const socket = createConnection({ host, port });
    let response = "";
    const deadline = setTimeout(() => socket.destroy(new Error("ClamAV timeout")), 30000);
    socket.once("error", reject);
    socket.once("close", () => {
      clearTimeout(deadline);
      reject(new Error("ClamAV closed without a verdict"));
    });
    socket.on("data", chunk => {
      response += chunk.toString();
      if (response.length > 4096) return socket.destroy();
      if (!response.includes("\0")) return;
      if (response === "stream: OK\0") resolve("clean");
      else if (/^stream: [^\0\r\n]+ FOUND\0$/.test(response)) resolve("infected");
      else reject(new Error("ClamAV scan failed"));
      socket.destroy();
    });
    socket.once("connect", () => {
      socket.write("zINSTREAM\0");
      let offset = 0;
      function send() {
        while (offset < data.length) {
          const part = data.subarray(offset, offset + 65536);
          const size = Buffer.alloc(4);
          size.writeUInt32BE(part.length);
          offset += part.length;
          socket.write(size);
          if (!socket.write(part)) return socket.once("drain", send);
        }
        socket.write(Buffer.alloc(4));
      }
      send();
    });
  });
}
