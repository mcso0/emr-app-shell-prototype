import type { SVGProps } from "react";

import { cn } from "@/lib/utils";

/**
 * The eight shapes. Each state has its own glyph, so the icon reads without colour.
 * `stop` is not a work status: use it for product states such as a stopped device or a halted treatment.
 */
export type StateIconState = "request" | "to-do" | "in-progress" | "done" | "rework" | "hold" | "stop" | "cancel";

export type StateIconProps = Omit<SVGProps<SVGSVGElement>, "children" | "color"> & {
  state: StateIconState;
};

const roundedSquarePath =
  "M6 0.75H10C12.8995 0.75 15.25 3.10051 15.25 6V10C15.25 12.8995 12.8995 15.25 10 15.25H6C3.10051 15.25 0.75 12.8995 0.75 10V6C0.75 3.10051 3.10051 0.75 6 0.75Z";
const cancelRoundedSquarePath =
  "M0.75 6.75C0.75 3.43629 3.43629 0.75 6.75 0.75H10.75C14.0637 0.75 16.75 3.43629 16.75 6.75V10.75C16.75 14.0637 14.0637 16.75 10.75 16.75H6.75C3.43629 16.75 0.75 14.0637 0.75 10.75V6.75Z";

/**
 * A 16px rounded-square state icon: a tinted ground, a tone border and a glyph.
 * It marks a work state in queue group titles, status badges and rows. The state name always sits beside it,
 * so the icon is decorative: it is hidden from assistive technology unless you give it a name.
 */
function StateIcon({ state, className, ...props }: StateIconProps) {
  const named = props["aria-label"] !== undefined || props["aria-labelledby"] !== undefined;

  return (
    <svg
      data-slot="state-icon"
      data-state={state}
      viewBox={state === "cancel" ? "0 0 18 18" : "0 0 16 16"}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={named ? undefined : true}
      role={named ? "img" : undefined}
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      {state === "done" ? <DoneStateIcon /> : null}
      {state === "in-progress" ? <InProgressStateIcon /> : null}
      {state === "request" ? <RequestStateIcon /> : null}
      {state === "to-do" ? <TodoStateIcon /> : null}
      {state === "cancel" ? <CancelStateIcon /> : null}
      {state === "rework" ? <ReworkStateIcon /> : null}
      {state === "stop" ? <StopStateIcon /> : null}
      {state === "hold" ? <HoldStateIcon /> : null}
    </svg>
  );
}

function DoneStateIcon() {
  return (
    <>
      <path d={roundedSquarePath} fill="var(--state-icon-ground)" />
      <path d={roundedSquarePath} fill="var(--state-icon-done)" fillOpacity="0.06" />
      <path d={roundedSquarePath} stroke="var(--state-icon-done-border)" strokeWidth="1.5" />
      <path
        d="M11.026 5.00196C11.3181 4.69241 11.8209 4.66428 12.1494 4.93946C12.4778 5.21457 12.5075 5.68848 12.2157 5.99805L7.49933 10.9981C7.34839 11.1581 7.13165 11.2499 6.90447 11.25C6.67716 11.25 6.46064 11.1581 6.30961 10.9981L3.95088 8.49805C3.65897 8.18846 3.68871 7.71461 4.01721 7.43946C4.34575 7.16439 4.84861 7.19241 5.14061 7.50196L6.90343 9.3711L11.026 5.00196Z"
        fill="var(--state-icon-done)"
      />
    </>
  );
}

function InProgressStateIcon() {
  return (
    <>
      <path d={roundedSquarePath} fill="var(--state-icon-ground)" />
      <path d={roundedSquarePath} fill="var(--state-icon-progress)" fillOpacity="0.06" />
      <path d={roundedSquarePath} stroke="var(--state-icon-progress-border)" strokeWidth="1.5" />
      <path
        d="M8 4C8 3.72386 8.22386 3.5 8.5 3.5L9.5 3.5C11.1569 3.5 12.5 4.84315 12.5 6.5V9.5C12.5 11.1569 11.1569 12.5 9.5 12.5H8.5C8.22386 12.5 8 12.2761 8 12V4Z"
        fill="var(--state-icon-progress)"
      />
    </>
  );
}

function RequestStateIcon() {
  return (
    <>
      <path d={roundedSquarePath} fill="var(--state-icon-ground)" />
      <path d={roundedSquarePath} fill="var(--state-icon-todo)" fillOpacity="0.06" />
      <path d={roundedSquarePath} stroke="var(--state-icon-todo-border)" strokeWidth="1.5" />
      <path
        d="M11.25 7.25C11.6642 7.25 12 7.58579 12 8C12 8.41422 11.6642 8.75 11.25 8.75H4.75C4.33579 8.75 4 8.41422 4 8C4 7.58579 4.33579 7.25 4.75 7.25H11.25Z"
        fill="var(--state-icon-todo)"
      />
      <path
        d="M8.21973 4.96973C8.51262 4.67684 8.98738 4.67684 9.28027 4.96973L11.7803 7.46973C12.0732 7.76262 12.0732 8.23738 11.7803 8.53028L9.28027 11.0303C8.98738 11.3232 8.51262 11.3232 8.21973 11.0303C7.92683 10.7374 7.92683 10.2626 8.21973 9.96973L10.1895 8L8.21973 6.03028C7.92683 5.73738 7.92683 5.26262 8.21973 4.96973Z"
        fill="var(--state-icon-todo)"
      />
    </>
  );
}

function TodoStateIcon() {
  return (
    <>
      <path d="M0 6C0 2.68629 2.68629 0 6 0H10C13.3137 0 16 2.68629 16 6V10C16 13.3137 13.3137 16 10 16H6C2.68629 16 0 13.3137 0 10V6Z" fill="var(--state-icon-ground)" />
      <path d="M0 6C0 2.68629 2.68629 0 6 0H10C13.3137 0 16 2.68629 16 6V10C16 13.3137 13.3137 16 10 16H6C2.68629 16 0 13.3137 0 10V6Z" fill="var(--state-icon-todo)" fillOpacity="0.06" />
      <path
        d="M5.04248 14.8064C5.08536 14.5897 5.29577 14.4507 5.51542 14.4742C5.67423 14.4912 5.83588 14.5 6 14.5V16C5.73691 16 5.47786 15.9826 5.22377 15.9495C5.0047 15.9209 4.86387 15.7091 4.90675 15.4924L5.04248 14.8064ZM6.6 14.5C6.82091 14.5 7 14.6791 7 14.9V15.6C7 15.8209 6.82091 16 6.6 16H6V14.5H6.6ZM10 14.5V16H9.4C9.17909 16 9 15.8209 9 15.6V14.9C9 14.6791 9.17909 14.5 9.4 14.5H10ZM11.0926 15.4925C11.1353 15.7092 10.9944 15.9209 10.7754 15.9495C10.5216 15.9826 10.2628 16 10 16V14.5C10.164 14.5 10.3256 14.4912 10.4843 14.4742C10.7041 14.4507 10.9146 14.5899 10.9573 14.8067L11.0926 15.4925ZM1.92446 12.7215C2.10804 12.5986 2.35512 12.6491 2.49375 12.8211C2.6968 13.073 2.92649 13.3027 3.17835 13.5058C3.35052 13.6446 3.40087 13.8921 3.27752 14.0757L3.08301 14.3652L2.99805 14.4941L2.88876 14.6568C2.76569 14.8399 2.5166 14.8899 2.34177 14.7552C1.9303 14.4383 1.56112 14.0692 1.24416 13.6578C1.10933 13.4828 1.15958 13.2334 1.34318 13.1105L1.92446 12.7215ZM14.656 13.1105C14.8395 13.2334 14.8897 13.4827 14.7549 13.6577C14.438 14.0691 14.069 14.4381 13.6576 14.755C13.4826 14.8898 13.2334 14.8396 13.1104 14.6562L12.916 14.3662L12.7215 14.0755C12.5986 13.892 12.6491 13.6449 12.8211 13.5062C13.0731 13.3031 13.303 13.0732 13.5062 12.8212C13.6448 12.6492 13.892 12.5987 14.0756 12.7217L14.656 13.1105ZM0 10V9.4C0 9.17909 0.179086 9 0.4 9H1.1C1.32091 9 1.5 9.17909 1.5 9.4V10C1.5 10.164 1.50879 10.3256 1.52577 10.4843C1.54929 10.7041 1.41006 10.9145 1.1932 10.9573L0.506493 11.0926C0.289832 11.1353 0.0781623 10.9944 0.0498353 10.7754C0.0170014 10.5216 0 10.2628 0 10ZM16 10C16 10.2628 15.9826 10.5216 15.9495 10.7754C15.9209 10.9944 15.7092 11.1353 15.4925 11.0926L14.8067 10.9573C14.5899 10.9146 14.4507 10.7041 14.4742 10.4843C14.4912 10.3256 14.5 10.164 14.5 10V9.4C14.5 9.17909 14.6791 9 14.9 9H15.6C15.8209 9 16 9.17909 16 9.4V10ZM0 6C0 5.73696 0.0169552 5.47787 0.0497987 5.22377C0.0781155 5.00469 0.289925 4.86384 0.506631 4.90669L1.1935 5.04252C1.41023 5.08537 1.54932 5.2958 1.5258 5.51547C1.5088 5.67426 1.5 5.8359 1.5 6V6.6C1.5 6.82091 1.32091 7 1.1 7H0.4C0.179086 7 0 6.82091 0 6.6V6ZM16 6.6C16 6.82091 15.8209 7 15.6 7H14.9C14.6791 7 14.5 6.82091 14.5 6.6V6C14.5 5.83588 14.4912 5.67423 14.4742 5.51542C14.4507 5.29577 14.5897 5.08536 14.8064 5.04248L15.4924 4.90675C15.7091 4.86387 15.9209 5.0047 15.9495 5.22377C15.9826 5.47786 16 5.73691 16 6V6.6ZM3.08398 1.63379L3.27853 1.92446C3.40139 2.10804 3.35089 2.35512 3.17891 2.49375C2.92695 2.69686 2.69715 2.92663 2.49402 3.17858C2.35527 3.35067 2.10792 3.40108 1.92435 3.27793L1.63379 3.08301L1.34323 2.88854C1.15961 2.76565 1.10937 2.51624 1.24422 2.34122C1.56113 1.9299 1.93022 1.56084 2.34156 1.24396C2.51645 1.10922 2.76566 1.15928 2.88866 1.34263L3.08398 1.63379ZM13.1105 1.34318C13.2334 1.15958 13.4828 1.10933 13.6578 1.24416C14.0692 1.56112 14.4383 1.9303 14.7552 2.34177C14.8899 2.51659 14.8399 2.76569 14.6568 2.88876L14.3668 3.0836C14.3665 3.08382 14.366 3.08378 14.3657 3.0835C14.3654 3.08321 14.365 3.08317 14.3647 3.08339L14.0757 3.27752C13.8921 3.40087 13.6446 3.35052 13.5058 3.17835C13.3027 2.92649 13.073 2.6968 12.8211 2.49375C12.6491 2.35512 12.5986 2.10804 12.7215 1.92446L13.1105 1.34318ZM6.6 0C6.82091 0 7 0.179086 7 0.4V1.1C7 1.32091 6.82091 1.5 6.6 1.5H6C5.8359 1.5 5.67426 1.5088 5.51547 1.5258C5.2958 1.54932 5.08537 1.41023 5.04252 1.1935L4.90669 0.506631C4.86384 0.289925 5.00469 0.0781155 5.22377 0.0497987C5.47787 0.0169552 5.73696 0 6 0H6.6ZM10 0C10.2628 0 10.5216 0.0170014 10.7754 0.0498353C10.9944 0.0781623 11.1353 0.289832 11.0926 0.506493L10.9573 1.1932C10.9145 1.41006 10.7041 1.54929 10.4843 1.52577C10.3256 1.50879 10.164 1.5 10 1.5H9.4C9.17909 1.5 9 1.32091 9 1.1V0.4C9 0.179086 9.17909 0 9.4 0H10Z"
        fill="var(--state-icon-todo)"
      />
    </>
  );
}

function CancelStateIcon() {
  return (
    <>
      <path d={cancelRoundedSquarePath} fill="var(--state-icon-ground)" />
      <path d={cancelRoundedSquarePath} fill="var(--state-icon-cancel)" fillOpacity="0.06" />
      <path d={cancelRoundedSquarePath} stroke="var(--state-icon-cancel-border)" strokeWidth="1.5" />
      <path
        d="M11.2197 5.21965C11.5126 4.92679 11.9873 4.92677 12.2802 5.21965C12.573 5.51255 12.573 5.98736 12.2802 6.2802L9.81049 8.74993L12.2802 11.2197C12.573 11.5125 12.573 11.9874 12.2802 12.2802C11.9874 12.573 11.5126 12.5729 11.2197 12.2802L8.74994 9.81047L6.28022 12.2802C5.98737 12.573 5.51258 12.5729 5.21967 12.2802C4.92678 11.9873 4.92678 11.5125 5.21967 11.2197L7.6894 8.74993L5.21967 6.2802C4.92678 5.98731 4.92678 5.51255 5.21967 5.21965C5.51257 4.92679 5.98733 4.92677 6.28022 5.21965L8.74994 7.68938L11.2197 5.21965Z"
        fill="var(--state-icon-cancel)"
      />
    </>
  );
}

function ReworkStateIcon() {
  return (
    <>
      <path d={roundedSquarePath} fill="var(--state-icon-ground)" />
      <path d={roundedSquarePath} fill="var(--state-icon-rework)" fillOpacity="0.06" />
      <path d={roundedSquarePath} stroke="var(--state-icon-rework-border)" strokeWidth="1.5" />
      <path
        d="M10.3437 8.7617C10.3437 7.88792 9.63547 7.17966 8.7617 7.17966H6.65048L6.97366 7.50284C7.24825 7.77743 7.24825 8.22252 6.97366 8.49711C6.69907 8.7717 6.25398 8.7717 5.97939 8.49711L4.45594 6.97366C4.18135 6.69907 4.18135 6.25398 4.45594 5.97939L5.97939 4.45594C6.25398 4.18135 6.69907 4.18135 6.97366 4.45594C7.24825 4.73053 7.24825 5.17562 6.97366 5.45021L6.65048 5.7734H8.7617C10.4121 5.7734 11.75 7.11127 11.75 8.7617C11.75 10.4121 10.4121 11.75 8.7617 11.75H7.99997C7.61165 11.75 7.29684 11.4352 7.29684 11.0469C7.29684 10.6585 7.61165 10.3437 7.99997 10.3437H8.7617C9.63547 10.3437 10.3437 9.63547 10.3437 8.7617Z"
        fill="var(--state-icon-rework)"
      />
    </>
  );
}

function StopStateIcon() {
  return (
    <>
      <path d={roundedSquarePath} fill="var(--state-icon-ground)" />
      <path d={roundedSquarePath} fill="var(--state-icon-stop)" fillOpacity="0.06" />
      <path d={roundedSquarePath} stroke="var(--state-icon-stop-border)" strokeWidth="1.5" />
      <path
        d="M4.5 6.5C4.5 5.39543 5.39543 4.5 6.5 4.5H9.5C10.6046 4.5 11.5 5.39543 11.5 6.5V9.5C11.5 10.6046 10.6046 11.5 9.5 11.5H6.5C5.39543 11.5 4.5 10.6046 4.5 9.5V6.5Z"
        fill="var(--state-icon-stop)"
      />
    </>
  );
}

function HoldStateIcon() {
  return (
    <>
      <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="5.25" fill="var(--state-icon-ground)"/>
      <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="5.25" fill="var(--state-icon-hold)" fillOpacity="0.06"/>
      <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="5.25" stroke="var(--state-icon-hold-border)" strokeWidth="1.5"/>
      <path d="M4.75 5.5C4.75 4.94772 5.19772 4.5 5.75 4.5H6.25C6.80228 4.5 7.25 4.94772 7.25 5.5V10.5C7.25 11.0523 6.80228 11.5 6.25 11.5H5.75C5.19772 11.5 4.75 11.0523 4.75 10.5V5.5Z" fill="var(--state-icon-hold)"/>
      <path d="M8.75 5.5C8.75 4.94772 9.19772 4.5 9.75 4.5H10.25C10.8023 4.5 11.25 4.94772 11.25 5.5V10.5C11.25 11.0523 10.8023 11.5 10.25 11.5H9.75C9.19772 11.5 8.75 11.0523 8.75 10.5V5.5Z" fill="var(--state-icon-hold)"/>
    </>
  );
}

export { StateIcon };
