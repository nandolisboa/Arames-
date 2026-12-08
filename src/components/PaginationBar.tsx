interface PaginationBarProps {
  currentPage: number;
  pageCount: number;
  pageSize: number;
  totalItems: number;
  itemUnit?: string;
  onPageChange: (nextPage: number) => void;
}

export function PaginationBar({
  currentPage,
  pageCount,
  pageSize,
  totalItems,
  itemUnit,
  onPageChange,
}: PaginationBarProps) {
  if (pageCount <= 1) return null;

  const start = currentPage * pageSize + 1;
  const end = Math.min((currentPage + 1) * pageSize, totalItems);

  return (
    <div className="pager">
      <button
        className="btn secondary small"
        disabled={currentPage === 0}
        type="button"
        onClick={() => onPageChange(Math.max(0, currentPage - 1))}
      >
        Anterior
      </button>
      <span>
        {start}–{end} de {totalItems}
        {itemUnit ? ` ${itemUnit}` : ''}
      </span>
      <button
        className="btn secondary small"
        disabled={currentPage >= pageCount - 1}
        type="button"
        onClick={() => onPageChange(Math.min(pageCount - 1, currentPage + 1))}
      >
        Próxima
      </button>
    </div>
  );
}
