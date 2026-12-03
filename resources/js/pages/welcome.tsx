import { useEffect, useState } from 'react';
import { Link } from '@inertiajs/react';

type Category = {
    id: number;
    name: string;
    slug?: string;
};

type Size = {
    id: number;
    size_name?: string;
    name?: string;
    size?: string;
    price: number | string;
    is_available?: boolean;
};

type Addon = {
    id: number;
    name: string;
    price: number | string;
    is_available?: boolean;
};

type Product = {
    id: number;
    name: string;
    description?: string | null;
    image?: string | null;
    image_url?: string | null;
    category_id?: number | string;
    category?: Category | null;
    sizes?: Size[];
    addons?: Addon[];
};

type CartItem = {
    id: string;
    product_id: number;
    size_id: number;
    addon_ids: number[];
    name: string;
    size: string;
    addons: string[];
    quantity: number;
    price: number;
};

type Props = {
    categories?: Category[];
    products?: Product[];
};

export default function Welcome({ categories = [], products = [] }: Props) {
    const [categoryId, setCategoryId] = useState<number | null>(null);

    const [product, setProduct] = useState<Product | null>(null);
    const [size, setSize] = useState<Size | null>(null);
    const [addons, setAddons] = useState<number[]>([]);
    const [quantity, setQuantity] = useState(1);

    const CART_STORAGE_KEY = 'coffee_cart';

    const [cart, setCart] = useState<CartItem[]>(() => {
        if (typeof window === 'undefined') {
            return [];
        }

        try {
            const raw = window.localStorage.getItem(CART_STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        try {
            window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        } catch {
            // Ignore storage write failures (private mode/quota).
        }
    }, [cart]);

    // CHECKOUT STATES
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [tableNumber, setTableNumber] = useState('');
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'gcash'>(
        'cash',
    );
    const [customerCode, setCustomerCode] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // ORDER CONFIRMATION
    const [orderConfirmation, setOrderConfirmation] = useState<{
        order_number: string;
        total_amount: number;
        payment_method: string;
        customer_code: string;
    } | null>(null);

    const money = (value: number | string) =>
        new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: 'PHP',
        }).format(Number(value) || 0);

    const availableProducts =
        categoryId === null
            ? products
            : products.filter(
                  (p) => Number(p.category_id ?? p.category?.id) === categoryId,
              );

    const openProduct = (p: Product) => {
        setProduct(p);

        const availableSizes = (p.sizes ?? []).filter(
            (s) => s.is_available !== false,
        );

        setSize(availableSizes[0] ?? null);
        setAddons([]);
        setQuantity(1);
    };

    const closeProduct = () => {
        setProduct(null);
        setSize(null);
        setAddons([]);
        setQuantity(1);
    };

    const toggleAddon = (id: number) => {
        setAddons((previous) =>
            previous.includes(id)
                ? previous.filter((item) => item !== id)
                : [...previous, id],
        );
    };

    const selectedAddons = (product?.addons ?? []).filter(
        (a) => a.is_available !== false && addons.includes(a.id),
    );

    const currentPrice =
        (Number(size?.price) || 0) +
        selectedAddons.reduce((sum, a) => sum + Number(a.price), 0);

    // ADD PRODUCT TO CART
    const addToCart = () => {
        if (!product || !size) return;

        const addonNames = selectedAddons.map((a) => a.name);

        const selectedAddonIds = selectedAddons.map((a) => a.id);

        const cartId = `${product.id}-${size.id}-${selectedAddonIds.slice().sort((a, b) => a - b).join('-')}`;

        const newItem: CartItem = {
            id: cartId,
            product_id: product.id,
            size_id: size.id,
            addon_ids: selectedAddonIds,
            name: product.name,
            size: size.size_name ?? size.name ?? size.size ?? 'Regular',
            addons: addonNames,
            quantity,
            price: currentPrice,
        };

        setCart((previous) => {
            const existing = previous.find((item) => item.id === cartId);

            if (existing) {
                return previous.map((item) =>
                    item.id === cartId
                        ? { ...item, quantity: item.quantity + quantity }
                        : item,
                );
            }

            return [...previous, newItem];
        });

        closeProduct();
    };

    // CART QUANTITY CONTROLS
    const decreaseCartQuantity = (id: string) => {
        setCart((previous) =>
            previous
                .map((item) =>
                    item.id === id
                        ? { ...item, quantity: item.quantity - 1 }
                        : item,
                )
                .filter((item) => item.quantity > 0),
        );
    };

    const increaseCartQuantity = (id: string) => {
        setCart((previous) =>
            previous.map((item) =>
                item.id === id
                    ? { ...item, quantity: item.quantity + 1 }
                    : item,
            ),
        );
    };

    const removeFromCart = (id: string) => {
        setCart((previous) => previous.filter((item) => item.id !== id));
    };

    const total = cart.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
    );

    const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    // CLOSE CHECKOUT
    const closeCheckout = () => {
        if (isSubmitting) return;
        setIsCheckoutOpen(false);
    };

    // SUBMIT ORDER TO LARAVEL
    const handlePlaceOrder = async () => {
        if (!tableNumber.trim()) {
            alert('Please enter your table number.');
            return;
        }

        if (!/^[A-Z0-9]{8}$/.test(customerCode)) {
            alert('Please enter a valid 8-character customer access code.');
            return;
        }

        if (cart.length === 0) {
            alert('Your cart is empty.');
            return;
        }

        if (isSubmitting) return;

        setIsSubmitting(true);

        try {
            const csrfToken = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;

            const response = await fetch('/orders', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}),
                },
                body: JSON.stringify({
                    table_number: tableNumber.trim(),
                    payment_method: paymentMethod,
                    customer_code: customerCode,
                    items: cart.map((item) => ({
                        product_id: item.product_id,
                        size_id: item.size_id,
                        quantity: item.quantity,
                        addons: item.addon_ids,
                    })),
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                if (data.errors) {
                    const firstError = Object.values(data.errors)
                        .flat()
                        .find((error) => typeof error === 'string');

                    alert(firstError || 'Failed to place order.');
                } else {
                    alert(data.message || 'Failed to place order.');
                }

                return;
            }

            // SAVE ORDER CONFIRMATION FOR DISPLAY
            setOrderConfirmation({
                order_number: data.order.order_number,
                total_amount: Number(data.order.total_amount),
                payment_method: data.order.payment_method,
                customer_code: customerCode,
            });

            setCart([]);
            setTableNumber('');
            setPaymentMethod('cash');
            setCustomerCode('');
            setIsCheckoutOpen(false);
        } catch (error) {
            console.error('Order submission error:', error);
            alert('Something went wrong while placing your order.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#f8f6f2] text-[#38281f]">
            {/* HEADER */}
            <header className="border-b bg-white px-6 py-5">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold">coffeeNa</h1>
                        <p className="text-sm text-gray-500">
                            Your coffee, your way.
                        </p>
                    </div>

                    <div className="flex items-center gap-3">
                        <Link
                            href="/order-history"
                            className="font-medium text-[#38281f] hover:underline"
                        >
                            Order History
                        </Link>

                        <Link
                            href="/track-order"
                            className="track-btn px-4 py-2 text-sm"
                        >
                            <span>Track Order</span>
                        </Link>

                        <div className="rounded-full bg-[#38281f] px-4 py-2 text-white">
                            Cart ({cartCount})
                        </div>
                    </div>
                </div>
            </header>

            {/* HERO */}
            <section className="mx-auto max-w-7xl px-6 py-10">
                <div className="rounded-3xl bg-[#38281f] p-10 text-white">
                    <h2 className="text-4xl font-bold">Welcome to coffeeNa</h2>

                    <p className="mt-3 text-[#e5d6c9]">
                        Order your favorite coffee from your table.
                    </p>
                </div>
            </section>

            {/* MENU */}
            <section className="mx-auto max-w-7xl px-6 pb-12">
                <h2 className="mb-6 text-3xl font-bold">Our Menu</h2>

                {/* CATEGORY BUTTONS */}
                <div className="mb-8 flex flex-wrap gap-3">
                    <button
                        type="button"
                        onClick={() => setCategoryId(null)}
                        className={`cursor-pointer rounded-full px-5 py-3 ${
                            categoryId === null
                                ? 'bg-[#38281f] text-white'
                                : 'bg-white text-[#38281f]'
                        }`}
                    >
                        All
                    </button>

                    {categories.map((category) => (
                        <button
                            type="button"
                            key={category.id}
                            onClick={() => setCategoryId(Number(category.id))}
                            className={`cursor-pointer rounded-full px-5 py-3 ${
                                categoryId === Number(category.id)
                                    ? 'bg-[#38281f] text-white'
                                    : 'bg-white text-[#38281f]'
                            }`}
                        >
                            {category.name}
                        </button>
                    ))}
                </div>

                {/* PRODUCT GRID */}
                {availableProducts.length === 0 ? (
                    <p className="rounded-xl bg-white p-8 text-center">
                        No products available in this category.
                    </p>
                ) : (
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {availableProducts.map((p) => {
                            const prices = (p.sizes ?? [])
                                .filter((s) => s.is_available !== false)
                                .map((s) => Number(s.price));

                            const startingPrice =
                                prices.length > 0 ? Math.min(...prices) : 0;

                            return (
                                <div
                                    key={p.id}
                                    className="overflow-hidden rounded-2xl bg-white shadow-sm"
                                >
                                    <div className="flex h-48 items-center justify-center bg-[#eee8e1]">
                                        {p.image_url || p.image ? (
                                            <img
                                                src={
                                                    p.image_url ?? p.image ?? ''
                                                }
                                                alt={p.name}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <span className="text-6xl">☕</span>
                                        )}
                                    </div>

                                    <div className="p-5">
                                        <p className="text-sm text-[#98775c]">
                                            {p.category?.name ?? 'Menu'}
                                        </p>

                                        <h3 className="mt-1 text-xl font-bold">
                                            {p.name}
                                        </h3>

                                        <p className="mt-2 text-sm text-gray-500">
                                            {p.description ??
                                                'Freshly prepared for you.'}
                                        </p>

                                        <div className="mt-5 flex items-center justify-between gap-3">
                                            <div>
                                                <p className="text-xs text-gray-500">
                                                    Starting at
                                                </p>

                                                <p className="font-bold">
                                                    {money(startingPrice)}
                                                </p>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => openProduct(p)}
                                                className="cursor-pointer rounded-xl bg-[#38281f] px-4 py-3 text-sm text-white hover:bg-[#594132]"
                                            >
                                                Choose Options
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* CART */}
            <section className="mx-auto max-w-7xl px-6 pb-20">
                <div className="rounded-3xl bg-white p-6">
                    <h2 className="mb-6 text-2xl font-bold">Your Cart</h2>

                    {cart.length === 0 ? (
                        <p className="text-center text-gray-500">
                            Your cart is empty.
                        </p>
                    ) : (
                        <>
                            {cart.map((item) => (
                                <div
                                    key={item.id}
                                    className="flex flex-col justify-between gap-3 border-b py-4 sm:flex-row"
                                >
                                    <div>
                                        <h3 className="font-bold">
                                            {item.name}
                                        </h3>

                                        <p className="text-sm text-gray-500">
                                            {item.size}
                                        </p>

                                        {item.addons.length > 0 && (
                                            <p className="text-sm text-gray-500">
                                                {item.addons.join(', ')}
                                            </p>
                                        )}

                                        <div className="mt-3 flex items-center gap-3">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    decreaseCartQuantity(
                                                        item.id,
                                                    )
                                                }
                                                className="cursor-pointer rounded-lg border px-3 py-1"
                                            >
                                                -
                                            </button>

                                            <span className="font-medium">
                                                {item.quantity}
                                            </span>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    increaseCartQuantity(
                                                        item.id,
                                                    )
                                                }
                                                className="cursor-pointer rounded-lg border px-3 py-1"
                                            >
                                                +
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4">
                                        <p className="font-bold">
                                            {money(item.price * item.quantity)}
                                        </p>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                removeFromCart(item.id)
                                            }
                                            className="cursor-pointer text-red-500"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </div>
                            ))}

                            <div className="mt-6 flex justify-between text-xl font-bold">
                                <span>Total</span>
                                <span>{money(total)}</span>
                            </div>

                            {/* CHECKOUT BUTTON */}
                            <button
                                type="button"
                                onClick={() => setIsCheckoutOpen(true)}
                                className="mt-6 w-full cursor-pointer rounded-xl bg-[#38281f] px-4 py-4 font-bold text-white hover:bg-[#594132]"
                            >
                                Proceed to Checkout
                            </button>
                        </>
                    )}
                </div>
            </section>

            {/* PRODUCT MODAL */}
            {product && (
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4"
                    onClick={closeProduct}
                >
                    <div
                        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="text-2xl font-bold">
                                {product.name}
                            </h2>

                            <button
                                type="button"
                                onClick={closeProduct}
                                className="cursor-pointer rounded-full bg-gray-100 px-4 py-2"
                            >
                                ✕
                            </button>
                        </div>

                        {/* SIZES */}
                        <div className="mt-6">
                            <h3 className="mb-3 font-bold">Select Size</h3>

                            {(product.sizes ?? [])
                                .filter((s) => s.is_available !== false)
                                .map((s) => (
                                    <button
                                        type="button"
                                        key={s.id}
                                        onClick={() => setSize(s)}
                                        className={`mb-3 flex w-full cursor-pointer items-center justify-between rounded-xl border p-4 ${
                                            size?.id === s.id
                                                ? 'border-[#38281f] bg-[#f4eee8]'
                                                : 'border-gray-200'
                                        }`}
                                    >
                                        <span>
                                            {s.size_name ??
                                                s.name ??
                                                s.size ??
                                                'Size'}
                                        </span>

                                        <span className="font-bold">
                                            {money(Number(s.price))}
                                        </span>
                                    </button>
                                ))}
                        </div>

                        {/* ADDONS */}
                        <div className="mt-6">
                            <h3 className="mb-3 font-bold">Add-ons</h3>

                            {(product.addons ?? []).filter(
                                (a) => a.is_available !== false,
                            ).length === 0 ? (
                                <p className="text-sm text-gray-500">
                                    No add-ons available.
                                </p>
                            ) : (
                                (product.addons ?? [])
                                    .filter((a) => a.is_available !== false)
                                    .map((a) => (
                                        <label
                                            key={a.id}
                                            className="mb-3 flex cursor-pointer items-center justify-between rounded-xl border p-4"
                                        >
                                            <span className="flex items-center gap-3">
                                                <input
                                                    type="checkbox"
                                                    checked={addons.includes(
                                                        a.id,
                                                    )}
                                                    onChange={() =>
                                                        toggleAddon(a.id)
                                                    }
                                                />

                                                {a.name}
                                            </span>

                                            <span>
                                                +{money(Number(a.price))}
                                            </span>
                                        </label>
                                    ))
                            )}
                        </div>

                        {/* QUANTITY */}
                        <div className="mt-6">
                            <h3 className="mb-3 font-bold">Quantity</h3>

                            <div className="flex items-center gap-4">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setQuantity((q) => Math.max(1, q - 1))
                                    }
                                    className="cursor-pointer rounded-xl border px-4 py-2"
                                >
                                    -
                                </button>

                                <span className="text-lg font-bold">
                                    {quantity}
                                </span>

                                <button
                                    type="button"
                                    onClick={() => setQuantity((q) => q + 1)}
                                    className="cursor-pointer rounded-xl border px-4 py-2"
                                >
                                    +
                                </button>
                            </div>
                        </div>

                        {/* ADD TO CART */}
                        <div className="mt-8 border-t pt-6">
                            <div className="mb-4 flex justify-between">
                                <span>Total</span>

                                <span className="text-xl font-bold">
                                    {money(currentPrice * quantity)}
                                </span>
                            </div>

                            <button
                                type="button"
                                disabled={!size}
                                onClick={addToCart}
                                className="w-full cursor-pointer rounded-xl bg-[#38281f] py-4 font-bold text-white hover:bg-[#594132] disabled:opacity-50"
                            >
                                Add to Cart
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* CHECKOUT MODAL */}
            {isCheckoutOpen && (
                <div
                    className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4"
                    onClick={closeCheckout}
                >
                    <div
                        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* CHECKOUT HEADER */}
                        <div className="mb-6 flex items-center justify-between">
                            <h2 className="text-2xl font-bold">Checkout</h2>

                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={closeCheckout}
                                className="cursor-pointer rounded-full bg-gray-100 px-4 py-2 disabled:opacity-50"
                            >
                                ✕
                            </button>
                        </div>

                        {/* TABLE NUMBER */}
                        <div className="mb-5">
                            <label className="mb-2 block font-medium">
                                Table Number
                            </label>

                            <input
                                type="text"
                                value={tableNumber}
                                onChange={(e) => setTableNumber(e.target.value)}
                                placeholder="Enter your table number"
                                className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#38281f]"
                            />
                        </div>

                        {/* CUSTOMER ACCESS CODE */}
                        <div className="mb-5">
                            <label className="mb-2 block font-medium">
                                Customer Access Code
                            </label>

                            <input
                                type="text"
                                value={customerCode}
                                onChange={(e) =>
                                    setCustomerCode(
                                        e.target.value.toUpperCase(),
                                    )
                                }
                                placeholder="Enter 8-character code"
                                maxLength={8}
                                className="w-full rounded-xl border border-gray-300 px-4 py-3 tracking-[0.2em] uppercase outline-none focus:border-[#38281f]"
                            />
                        </div>

                        {/* PAYMENT METHOD */}
                        <div className="mb-5">
                            <label className="mb-3 block font-medium">
                                Payment Method
                            </label>

                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setPaymentMethod('cash')}
                                    className={`cursor-pointer rounded-xl border p-4 ${
                                        paymentMethod === 'cash'
                                            ? 'border-[#38281f] bg-[#f4eee8]'
                                            : 'border-gray-300'
                                    }`}
                                >
                                    <span className="block font-bold">
                                        Cash
                                    </span>

                                    <span className="text-sm text-gray-500">
                                        Pay at counter
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPaymentMethod('gcash')}
                                    className={`cursor-pointer rounded-xl border p-4 ${
                                        paymentMethod === 'gcash'
                                            ? 'border-[#38281f] bg-[#f4eee8]'
                                            : 'border-gray-300'
                                    }`}
                                >
                                    <span className="block font-bold">
                                        GCash
                                    </span>

                                    <span className="text-sm text-gray-500">
                                        Online payment
                                    </span>
                                </button>
                            </div>

                            {/* GCASH QR CODE */}
                            {paymentMethod === 'gcash' && (
                                <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-5 text-center">
                                    <h3 className="text-xl font-bold text-gray-900">
                                        Pay via GCash
                                    </h3>

                                    <p className="mt-2 text-sm text-gray-600">
                                        Scan this QR code using your GCash app.
                                    </p>

                                    <div className="mx-auto mt-4 max-w-xs rounded-2xl bg-white p-4 shadow-sm">
                                        <img
                                            src="/images/gcash-qr.png"
                                            alt="coffeeNa GCash QR Code"
                                            className="w-full object-contain"
                                        />
                                    </div>

                                    <div className="mt-5 rounded-xl bg-white p-4">
                                        <p className="text-sm text-gray-500">
                                            Amount to Pay
                                        </p>

                                        <p className="mt-1 text-3xl font-bold text-[#38281f]">
                                            {money(total)}
                                        </p>
                                    </div>

                                    <div className="mt-4 text-sm text-gray-600">
                                        <p className="font-medium">
                                            Payment Instructions
                                        </p>

                                        <ol className="mt-2 space-y-2 text-left">
                                            <li>1. Open your GCash app.</li>

                                            <li>2. Scan the QR code above.</li>

                                            <li>
                                                3. Enter the exact amount shown.
                                            </li>

                                            <li>4. Confirm your payment.</li>
                                        </ol>
                                    </div>

                                    <p className="mt-4 text-xs text-blue-800">
                                        Your payment will be verified by our
                                        staff.
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* ORDER SUMMARY */}
                        <div className="mb-5 rounded-2xl bg-[#f8f6f2] p-4">
                            <h3 className="mb-4 font-bold">Order Summary</h3>

                            {cart.map((item) => (
                                <div
                                    key={item.id}
                                    className="mb-4 flex justify-between gap-4"
                                >
                                    <div>
                                        <p className="font-medium">
                                            {item.name} x {item.quantity}
                                        </p>

                                        <p className="text-sm text-gray-500">
                                            {item.size}
                                        </p>

                                        {item.addons.length > 0 && (
                                            <p className="text-sm text-gray-500">
                                                {item.addons.join(', ')}
                                            </p>
                                        )}
                                    </div>

                                    <span className="font-medium">
                                        {money(item.price * item.quantity)}
                                    </span>
                                </div>
                            ))}

                            <div className="mt-4 flex justify-between border-t pt-4 text-lg font-bold">
                                <span>Total</span>
                                <span>{money(total)}</span>
                            </div>
                        </div>

                        {/* PLACE ORDER */}
                        <button
                            type="button"
                            disabled={
                                !tableNumber.trim() ||
                                customerCode.length !== 8 ||
                                cart.length === 0 ||
                                isSubmitting
                            }
                            onClick={handlePlaceOrder}
                            className="w-full cursor-pointer rounded-xl bg-[#38281f] px-4 py-4 font-bold text-white hover:bg-[#594132] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSubmitting
                                ? 'Submitting Order...'
                                : 'Place Order'}
                        </button>

                        <p className="mt-3 text-center text-xs text-gray-500">
                            Please review your order before submitting.
                        </p>
                    </div>
                </div>
            )}

            {/* ORDER SUCCESS MODAL */}
            {orderConfirmation && (
                <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/60 p-4">
                    <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-8 text-center">
                        <div className="mb-4 text-5xl">
                            {orderConfirmation.payment_method === 'gcash'
                                ? '💙'
                                : '☕'}
                        </div>

                        <h2 className="text-2xl font-bold">
                            Order Placed Successfully!
                        </h2>

                        <p className="mt-2 text-gray-500">
                            Thank you for ordering from coffeeNa.
                        </p>

                        {/* PAYMENT STATUS MESSAGE */}
                        {orderConfirmation.payment_method === 'gcash' ? (
                            <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4">
                                <h3 className="font-bold text-blue-900">
                                    Payment Pending Verification
                                </h3>

                                <p className="mt-2 text-sm text-blue-800">
                                    Your order has been submitted. Please wait
                                    for our staff to verify your GCash payment.
                                </p>
                            </div>
                        ) : (
                            <div className="mt-5 rounded-2xl bg-[#f8f6f2] p-4">
                                <h3 className="font-bold text-[#38281f]">
                                    Please Pay at the Counter
                                </h3>

                                <p className="mt-2 text-sm text-gray-600">
                                    Your order has been submitted. Please pay
                                    when requested by our staff.
                                </p>
                            </div>
                        )}

                        {/* ORDER DETAILS */}
                        <div className="mt-6 rounded-2xl bg-[#f8f6f2] p-5 text-left">
                            <p className="text-sm text-gray-500">
                                Order Number
                            </p>

                            <p className="text-xl font-bold">
                                {orderConfirmation.order_number}
                            </p>

                            <div className="mt-4 flex justify-between">
                                <span>Payment Method</span>

                                <span className="font-medium capitalize">
                                    {orderConfirmation.payment_method}
                                </span>
                            </div>

                            <div className="mt-3 flex justify-between">
                                <span>Total</span>

                                <span className="font-bold">
                                    {money(orderConfirmation.total_amount)}
                                </span>
                            </div>
                        </div>

                        {/* CUSTOMER ACCESS CODE */}
                        <div className="mt-5 rounded-xl border-2 border-dashed border-[#98775c] bg-white p-4">
                            <p className="text-sm font-medium text-gray-500">
                                Your Customer Access Code
                            </p>

                            <p className="mt-2 text-2xl font-bold tracking-[0.3em] text-[#38281f]">
                                {orderConfirmation.customer_code}
                            </p>

                            <p className="mt-2 text-xs text-gray-500">
                                Keep this code safe. Use it to retrieve your
                                order history from another device.
                            </p>
                        </div>

                        {/* PAYMENT REMINDER */}
                        {orderConfirmation.payment_method === 'gcash' && (
                            <p className="mt-5 text-sm text-gray-500">
                                Keep your payment transaction receipt in case
                                our staff requests it.
                            </p>
                        )}

                        <a
                            href={`/track-order?order_number=${encodeURIComponent(orderConfirmation.order_number)}`}
                            className="track-btn mt-6 flex w-full py-3"
                        >
                            <span>Track My Order</span>
                        </a>

                        <button
                            type="button"
                            onClick={() => setOrderConfirmation(null)}
                            className="mt-3 w-full cursor-pointer rounded-xl bg-[#38281f] py-4 font-bold text-white hover:bg-[#594132]"
                        >
                            Back to Menu
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
