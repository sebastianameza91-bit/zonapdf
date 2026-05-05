export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex flex-col items-center justify-center px-4 text-white">
      <div className="text-center max-w-2xl">
        <div className="text-6xl mb-6">📑</div>
        <h1 className="text-5xl font-black mb-4 tracking-tight">ZonaPDF</h1>
        <p className="text-slate-300 text-lg mb-10 leading-relaxed">
          Define zonas en tus facturas o documentos y extrae datos automáticamente a Excel — sin escribir una sola línea de código.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
          <a href="/editor" className="bg-blue-600 hover:bg-blue-500 transition-colors rounded-2xl p-6 text-left">
            <div className="text-3xl mb-3">✏️</div>
            <h2 className="font-bold text-lg mb-1">Crear plantilla</h2>
            <p className="text-blue-200 text-sm">Sube un PDF de ejemplo y dibuja los campos que quieres extraer</p>
          </a>
          <a href="/process" className="bg-emerald-600 hover:bg-emerald-500 transition-colors rounded-2xl p-6 text-left">
            <div className="text-3xl mb-3">⚡</div>
            <h2 className="font-bold text-lg mb-1">Procesar lote</h2>
            <p className="text-emerald-200 text-sm">Aplica una plantilla a múltiples PDFs y descarga el Excel</p>
          </a>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-slate-400 text-sm">
          <span>✓ Soporta PDFs escaneados con OCR</span>
          <span>✓ Exporta a Excel en un clic</span>
          <span>✓ Sin registro</span>
        </div>
      </div>
    </main>
  );
}
