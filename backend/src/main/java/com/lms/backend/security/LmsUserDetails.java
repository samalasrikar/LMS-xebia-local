package com.lms.backend.security;

import lombok.Getter;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

@Getter
public class LmsUserDetails implements UserDetails {

    private static final long serialVersionUID = 1L;

    @Nullable
    private final String id;
    @Nullable
    private final String name;
    @Nullable
    private final String email;
    private final String password;
    private final String role;
    @Nullable
    private final String department;
    private final boolean active;
    private final Collection<? extends GrantedAuthority> authorities;

    public LmsUserDetails(@NonNull AppUser user) {
        this.id = user.getId();
        this.name = user.getName();
        this.email = user.getEmail();
        this.password = user.getPassword() != null ? user.getPassword() : "";
        this.role = normalizeRole(user.getRole());
        this.department = user.getDepartment();
        this.active = user.isActive();
        this.authorities = List.of(new SimpleGrantedAuthority("ROLE_" + this.role));
    }

    public LmsUserDetails(
            @Nullable String id,
            @Nullable String name,
            @Nullable String email,
            @Nullable String role,
            @Nullable String department) {
        this.id = id;
        this.name = name;
        this.email = email;
        this.password = "";
        this.role = normalizeRole(role);
        this.department = department;
        this.active = true;
        this.authorities = List.of(new SimpleGrantedAuthority("ROLE_" + this.role));
    }

    private static String normalizeRole(@Nullable String role) {
        return (role != null && !role.isBlank()) ? role.trim().toUpperCase() : "STUDENT";
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getUsername() {
        return email != null ? email : "";
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
