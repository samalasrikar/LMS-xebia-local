import React from "react";
import DeleteDialog from "@/shared/components/DeleteDialog";

export default function DeleteConfirmDialog({
    deleteTarget,
    setDeleteTarget,
    confirmDelete,
    isSharedAcrossBatches = false,
    sharedImpactText = "",
}) {
    if (!deleteTarget) return null;

    const baseMessage =
        deleteTarget.type === "module"
            ? "This will permanently delete this module and all its sub-modules and blocks. Existing assessment records and remaining learner progress stay intact."
            : deleteTarget.type === "submodule"
                ? "This will permanently remove this sub-module and its blocks from the curriculum. Remaining learner progress stays intact."
                : "This will permanently remove this learning block from the curriculum.";

    const fullMessage = isSharedAcrossBatches && sharedImpactText
        ? `${baseMessage} Shared Course Warning: ${sharedImpactText}`
        : baseMessage;

    return (
        <DeleteDialog
            show={!!deleteTarget}
            title={`Delete ${deleteTarget.type === "module" ? "Module" : deleteTarget.type === "submodule" ? "Sub-module" : "Block"}`}
            message={fullMessage}
            itemName={deleteTarget.title}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={confirmDelete}
        />
    );
}
