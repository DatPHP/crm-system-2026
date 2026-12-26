import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthStore } from "../store/auth.store";
import api from "../lib/axios";
import { apiErrorMessage } from "../lib/api-error";

const schema = z
  .object({
    companyName: z
      .string()
      .trim()
      .min(2, "Tên công ty tối thiểu 2 ký tự")
      .max(100, "Tên công ty tối đa 100 ký tự"),
    name: z.string().trim().min(2, "Tên tối thiểu 2 ký tự").max(100),
    email: z.string().trim().email("Email không hợp lệ"),
    password: z
      .string()
      .min(8, "Mật khẩu tối thiểu 8 ký tự")
      .max(72, "Mật khẩu tối đa 72 ký tự"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu không khớp",
    path: ["confirmPassword"],
  });

type FormData = z.infer<typeof schema>;

const inputClass =
  "w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-gray-400 dark:placeholder:text-gray-500";
const labelClass =
  "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1";

/**
 * Đăng ký CÔNG TY mới: tạo tenant + tài khoản chủ (SUPER_ADMIN).
 * Muốn vào một công ty có sẵn → nhờ quản trị viên công ty đó mời (trang Team).
 */
export default function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    try {
      const res = await api.post("/auth/register-company", {
        companyName: data.companyName,
        name: data.name,
        email: data.email,
        password: data.password,
      });
      setAuth(res.data.user, res.data.accessToken, res.data.refreshToken);
      toast.success(`Đã tạo công ty ${res.data.user?.tenant?.name ?? ""}!`);
      navigate("/dashboard");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Đăng ký thất bại"));
    }
  };

  const field = (
    name: keyof FormData,
    label: string,
    type = "text",
    placeholder = "",
  ) => (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input
        id={name}
        {...register(name)}
        type={type}
        className={inputClass}
        placeholder={placeholder}
      />
      {errors[name] && (
        <p className="text-red-500 text-sm mt-1">{errors[name]?.message}</p>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="bg-white dark:bg-gray-800 p-8 rounded-xl shadow-md w-full max-w-md">
        <h1 className="text-2xl font-bold text-center text-gray-900 dark:text-white">
          Register your company
        </h1>
        <p className="text-sm text-center text-gray-500 dark:text-gray-400 mt-1 mb-6">
          Tạo không gian làm việc riêng — bạn sẽ là chủ sở hữu (Super Admin).
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {field("companyName", "Company name", "text", "Công ty TNHH ABC")}
          {field("name", "Your full name", "text", "Nguyen Van A")}
          {field("email", "Work email", "email", "you@company.com")}
          {field("password", "Password", "password", "••••••••")}
          {field("confirmPassword", "Confirm password", "password", "••••••••")}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {isSubmitting ? "Đang tạo công ty..." : "Create company"}
          </button>
        </form>

        <p className="text-center text-xs text-gray-500 dark:text-gray-400 mt-4">
          Muốn tham gia công ty đã có? Hãy nhờ quản trị viên công ty mời bạn.
        </p>
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-2">
          Already have an account?{" "}
          <a href="/login" className="text-blue-600 hover:underline font-medium">
            Login
          </a>
        </p>
      </div>
    </div>
  );
}
