import React from "react";
import DeleteDialog from "@/shared/components/DeleteDialog";

export default function DeleteConfirmDialog({
    deleteTarget,
    setDeleteTarget,
    confirmDelete,
}) {
    if (!deleteTarget) return null;

    return (
        <DeleteDialog
            show={!!deleteTarget}
            title={`Delete ${deleteTarget.type === "module" ? "Module" : "Block"}`}
            message={
                deleteTarget.type === "module"
                    ? "This will permanently delete this module and all its blocks. This action cannot be undone."
                    : "This will permanently remove this learning block. This action cannot be undone."
            }
            itemName={deleteTarget.title}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={confirmDelete}
        />
    );
}
