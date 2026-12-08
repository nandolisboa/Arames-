import { PAGE_SIZE, fmtDate, gaugeTextClass, rowDate } from '../constants';
import type { ProductionRow } from '../types';
import { PaginationBar } from './PaginationBar';

interface ProductionRecordsListProps {
  rows: ProductionRow[];
  currentPage: number;
  isAdmin?: boolean;
  onPageChange: (nextPage: number) => void;
  onEdit?: (row: ProductionRow) => void;
  onDelete?: (row: ProductionRow) => void;
  onRepeat?: (row: ProductionRow) => void;
}

export function ProductionRecordsList({
  rows,
  currentPage,
  isAdmin = false,
  onPageChange,
  onEdit,
  onDelete,
  onRepeat,
}: ProductionRecordsListProps) {
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, pageCount - 1);
  const shown = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const canMutate = isAdmin && !!onEdit && !!onDelete;
  const hasActions = canMutate || !!onRepeat;

  return (
    <>
      <div className="saved-table-wrap">
        <table className="saved-table">
          <thead>
            <tr>
              <th>DATA</th>
              <th>ESTRIBO / MEDIDA</th>
              <th>TIPO</th>
              <th className="num">PÇ/UNID.</th>
              <th className="num">UNIDADES</th>
              <th className="num">TOTAL PÇ</th>
              {hasActions && <th />}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>{fmtDate(rowDate(r.production_date))}</td>
                <td>
                  <span className="saved-dimension">{r.measure || '—'}</span>
                  <span className={`saved-measure ${gaugeTextClass(r.gauge)}`}>
                    {r.gauge} mm
                  </span>
                </td>
                <td>{r.package_type}</td>
                <td className="num">
                  {Number(r.pieces_per_unit).toLocaleString('pt-BR')}
                </td>
                <td className="num">{Number(r.units).toLocaleString('pt-BR')}</td>
                <td className="num total-cell">
                  {Number(r.total_pieces).toLocaleString('pt-BR')}
                </td>
                {hasActions && (
                  <td className="saved-actions">
                    {onRepeat && (
                      <button
                        className="btn secondary small"
                        type="button"
                        onClick={() => onRepeat(r)}
                      >
                        Repetir
                      </button>
                    )}
                    {canMutate && (
                      <>
                        <button
                          className="btn secondary small"
                          type="button"
                          onClick={() => onEdit(r)}
                        >
                          Alterar
                        </button>
                        <button
                          className="btn danger small"
                          type="button"
                          onClick={() => onDelete(r)}
                        >
                          Apagar
                        </button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mobile-record-list">
        {shown.map((r) => (
          <article key={r.id} className="mobile-record-card">
            <div className="mobile-record-top">
              <div className="mobile-record-main">
                <strong className="mobile-record-measure">{r.measure || '—'}</strong>
                <span aria-hidden="true" className="meta-sep">
                  ·
                </span>
                <span className={`mobile-record-gauge ${gaugeTextClass(r.gauge)}`}>
                  {r.gauge} mm
                </span>
              </div>
              <div className="mobile-record-total">
                {Number(r.total_pieces).toLocaleString('pt-BR')} pç
              </div>
            </div>
            <div className="mobile-record-bottom">
              <div className="mobile-record-meta">
                <span>{fmtDate(rowDate(r.production_date))}</span>
                <span aria-hidden="true" className="meta-sep">
                  ·
                </span>
                <span>{r.package_type}</span>
                <span aria-hidden="true" className="meta-sep">
                  ·
                </span>
                <span>
                  {Number(r.pieces_per_unit).toLocaleString('pt-BR')} ×{' '}
                  {Number(r.units).toLocaleString('pt-BR')}
                </span>
              </div>
              {hasActions && (
                <div className="mobile-record-actions">
                  {onRepeat && (
                    <button
                      className="btn secondary small"
                      type="button"
                      onClick={() => onRepeat(r)}
                    >
                      Repetir
                    </button>
                  )}
                  {canMutate && (
                    <>
                      <button
                        className="btn secondary small"
                        type="button"
                        onClick={() => onEdit(r)}
                      >
                        Alterar
                      </button>
                      <button
                        className="btn danger small"
                        type="button"
                        onClick={() => onDelete(r)}
                      >
                        Apagar
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      <PaginationBar
        currentPage={safePage}
        pageCount={pageCount}
        pageSize={PAGE_SIZE}
        totalItems={rows.length}
        onPageChange={onPageChange}
      />
    </>
  );
}
