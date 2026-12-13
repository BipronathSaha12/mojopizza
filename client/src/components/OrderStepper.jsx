import { CheckCircle2, ChefHat, ClipboardCheck, Sparkles, Truck } from 'lucide-react';
import { ORDER_STAGES } from '../utils/storeBrand';

const STAGE_ICONS = {
  'Order Received': ClipboardCheck,
  'In Kitchen': ChefHat,
  'Sent to Delivery': Truck,
  Delivered: Sparkles,
};

export default function OrderStepper({ currentStatus }) {
  const activeIdx = Math.max(0, ORDER_STAGES.indexOf(currentStatus));
  const isAllDelivered = currentStatus === 'Delivered';

  return (
    <div className="w-full py-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 relative">
        {ORDER_STAGES.map((stage, idx) => {
          const Icon = STAGE_ICONS[stage] || CheckCircle2;
          const isCompleted = idx < activeIdx || isAllDelivered;
          const isCurrent = idx === activeIdx && !isAllDelivered;

          return (
            <div key={stage} className="flex flex-col items-center text-center relative">
              {idx < ORDER_STAGES.length - 1 && (
                <div
                  className={`hidden sm:block absolute top-5 left-[58%] right-[-42%] h-1 rounded ${
                    idx < activeIdx || isAllDelivered ? 'bg-[#16A34A]' : 'bg-[#EADCD0]'
                  }`}
                />
              )}
              <div
                className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${
                  isCompleted
                    ? 'bg-[#16A34A] border-[#16A34A] text-white shadow-sm'
                    : isCurrent
                    ? 'bg-[#B91C1C] border-[#B91C1C] text-white ring-4 ring-[#FEE2E2]'
                    : 'bg-white border-[#EADCD0] text-[#6B5B53]'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span
                className={`mt-2 text-xs sm:text-sm font-semibold ${
                  isCompleted
                    ? 'text-[#15803D]'
                    : isCurrent
                    ? 'text-[#B91C1C]'
                    : 'text-[#6B5B53]'
                }`}
              >
                <span className="sm:hidden">{idx + 1}. </span>
                {stage}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
