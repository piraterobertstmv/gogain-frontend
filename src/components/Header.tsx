import logo from "../assets/Logo.png"

export function Header({user} : {user: any}) {
    return (
    <div style={{ display: "flex", alignItems: "center", background: "#FFFFFF", borderBottom: "1px solid #E7E7E6" }}>
        <div className="p-3" style={{ marginLeft: "3vw" }}>
            <img src={logo} height={50} alt="GoGain"></img>
        </div>
        <span style={{ fontFamily: "var(--gg-font-heading)", fontSize: "26px", fontWeight: 700, marginLeft: "10vw", color: "#141414", letterSpacing: "-0.01em" }}>
            {"Hello " + (user.firstName || '') + ' 👋'}
        </span>
    </div>
    )
}
