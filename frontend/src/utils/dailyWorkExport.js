import ExcelJS from "exceljs";

export function formatUtcDateOnly(dateValue) {
  if (!dateValue) {
    return "—";
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatSubmissionDateTime(dateValue) {
  if (!dateValue) {
    return "—";
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export async function buildDailyWorkWorkbookBuffer(entries) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Activity Tracker";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Daily Work Report", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  worksheet.columns = [
    { header: "Employee ID", key: "employeeId", width: 26 },
    { header: "Employee Name", key: "employeeName", width: 24 },
    { header: "Employee Email", key: "employeeEmail", width: 28 },
    { header: "Work Description", key: "workDescription", width: 54 },
    { header: "Related Task", key: "relatedTask", width: 28 },
    { header: "Work Date", key: "workDate", width: 15 },
    { header: "Submitted By", key: "submittedBy", width: 22 },
    { header: "Created At", key: "createdAt", width: 24 },
    { header: "Updated At", key: "updatedAt", width: 24 },
  ];

  const headerRow = worksheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FF0F172A" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F5F9" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  worksheet.autoFilter = {
    from: "A1",
    to: "I1",
  };

  for (const entry of entries) {
    const row = worksheet.addRow({
      employeeId: entry.user?.id || "—",
      employeeName: entry.user?.name || "—",
      employeeEmail: entry.user?.email || "—",
      workDescription: entry.description || "",
      relatedTask: entry.task?.title || "General Work",
      workDate: formatUtcDateOnly(entry.workDate),
      submittedBy: entry.createdBy?.name || "—",
      createdAt: formatSubmissionDateTime(entry.createdAt),
      updatedAt: formatSubmissionDateTime(entry.updatedAt),
    });

    row.eachCell((cell) => {
      cell.alignment = {
        vertical: "top",
        horizontal: "left",
        wrapText: true,
      };
    });
  }

  return workbook.xlsx.writeBuffer();
}

export async function exportDailyWorkReportToExcel({ entries, selectedDate }) {
  if (!selectedDate) {
    return {
      exported: false,
      count: 0,
      message: "Please select a date to download the daily work report.",
    };
  }

  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      exported: false,
      count: 0,
      message: "No daily work records found for this date.",
    };
  }

  const buffer = await buildDailyWorkWorkbookBuffer(entries);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const filename = `Daily_Work_Report_${selectedDate}.xlsx`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return {
    exported: true,
    count: entries.length,
    filename,
  };
}
