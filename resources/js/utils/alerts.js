import Swal from "sweetalert2";

const toast = Swal.mixin({
    toast: true,
    position: "top-end",
    showConfirmButton: false,
    timer: 2600,
    timerProgressBar: true,
});

export async function confirmAction({
    title = "Are you sure?",
    text = "This action cannot be undone.",
    confirmButtonText = "Confirm",
    icon = "question",
}) {
    const result = await Swal.fire({
        title,
        text,
        icon,
        showCancelButton: true,
        confirmButtonText,
        cancelButtonText: "Cancel",
        confirmButtonColor: "#6d28d9",
        cancelButtonColor: "#4c1d95",
        reverseButtons: true,
        customClass: {
            popup: "rounded-2xl",
            confirmButton: "rounded-lg",
            cancelButton: "rounded-lg",
        },
    });

    return result.isConfirmed;
}

export function confirmDelete(label = "record") {
    return confirmAction({
        title: `Delete ${label}?`,
        text: "This record will be permanently removed.",
        confirmButtonText: "Delete",
        icon: "warning",
    });
}

export function notifySuccess(message) {
    return toast.fire({ icon: "success", title: message });
}

export function notifyError(message) {
    return Swal.fire({
        icon: "error",
        title: "Request failed",
        text: message,
        confirmButtonColor: "#6d28d9",
        customClass: { popup: "rounded-2xl", confirmButton: "rounded-lg" },
    });
}
