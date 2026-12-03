import { LifeBuoy, Mail, Phone, Clock, BookOpen } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";

export default function HelpSupportDialog({ open, onOpenChange, portalName = "Xebia LMS" }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-white p-6 rounded-2xl shadow-xl border border-slate-200">
        <DialogHeader className="border-b border-slate-100 pb-3">
          <DialogTitle className="flex items-center gap-3 text-base font-bold text-slate-900">
            <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center shrink-0">
              <LifeBuoy size={20} />
            </div>
            <div>
              <div>Help &amp; Support</div>
              <DialogDescription className="text-[12px] text-slate-500 font-normal mt-0.5">
                {portalName} assistance &amp; support channels
              </DialogDescription>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-2 text-[12.5px] text-slate-600 min-w-0">
          <p className="leading-relaxed">
            Need help navigating courses, managing cohorts, or resolving account access? Contact our Learning Operations &amp; IT Support team.
          </p>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/70 space-y-2.5 min-w-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <Mail size={14} className="text-[#6C1D5F] shrink-0 mt-0.5" />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-semibold text-slate-800">Email: </span>
                <a
                  href="mailto:enterprise-support@xebia.com"
                  className="text-[#6C1D5F] hover:underline font-medium"
                >
                  enterprise-support@xebia.com
                </a>
              </div>
            </div>
            <div className="flex items-start gap-2.5 min-w-0">
              <Phone size={14} className="text-[#6C1D5F] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-800">Support Desk: </span>
                <span>+1 (800) 555-0199</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 min-w-0">
              <Clock size={14} className="text-[#6C1D5F] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-800">Hours: </span>
                <span>Mon–Fri, 9:00 AM – 6:00 PM IST/EST</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 min-w-0">
              <BookOpen size={14} className="text-[#6C1D5F] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-800">Shortcut: </span>
                <span>Press Ctrl+K / ⌘K anytime to search</span>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-slate-100 pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-[12.5px] font-semibold"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
