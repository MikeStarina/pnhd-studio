import React from "react";
import AdminProductForm from "@/components/shared-components/profile/admin-product-form";

export const metadata = { title: "Новый товар | Админка | Пинхэд Студия" };

const AdminProductCreatePage = () => <AdminProductForm mode="create" />;

export default AdminProductCreatePage;
