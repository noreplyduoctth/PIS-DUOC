import { useEffect, useRef, useState } from "react";

function SignatureBox({ value, onChange, height = 90 }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const isDrawing = useRef(false);
  const lastPoint = useRef(null);
  const [hasSignature, setHasSignature] = useState(Boolean(value));

  const setupCanvas = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = container.clientWidth || 300;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#0f172a";

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
      };
      img.src = value;
    }
  };

  useEffect(() => {
    setupCanvas();
    window.addEventListener("resize", setupCanvas);

    return () => window.removeEventListener("resize", setupCanvas);
  }, []);

  useEffect(() => {
    setupCanvas();
    setHasSignature(Boolean(value));
  }, [value]);

  const getPoint = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const startDraw = (event) => {
    event.preventDefault();
    isDrawing.current = true;
    lastPoint.current = getPoint(event);
  };

  const draw = (event) => {
    if (!isDrawing.current) return;

    event.preventDefault();

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const point = getPoint(event);
    const prev = lastPoint.current;

    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();

    lastPoint.current = point;
    setHasSignature(true);
  };

  const stopDraw = () => {
    if (!isDrawing.current) return;

    isDrawing.current = false;
    lastPoint.current = null;

    const canvas = canvasRef.current;
    const dataUrl = canvas.toDataURL("image/png");
    onChange?.(dataUrl);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, rect.height);

    setHasSignature(false);
    onChange?.("");
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-2">
      <div
        ref={containerRef}
        className="overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white"
      >
        <canvas
          ref={canvasRef}
          className="block touch-none"
          onPointerDown={startDraw}
          onPointerMove={draw}
          onPointerUp={stopDraw}
          onPointerLeave={stopDraw}
          onPointerCancel={stopDraw}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">
          {hasSignature ? "Đã có chữ ký" : "Ký trực tiếp trong khung"}
        </span>

        <button
          type="button"
          onClick={clearSignature}
          className="h-7 rounded-lg bg-slate-100 px-3 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
        >
          Xóa ký
        </button>
      </div>
    </div>
  );
}

export default SignatureBox;